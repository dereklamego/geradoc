import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isFreePlan, remainingDocumentsOf } from '@/lib/plans';
import { useUser, useAuthActions } from '@/store/useAppStore';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Check,
  ChevronsUpDown,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  FileText,
  Save,
  Download,
  Sparkles,
  Loader2
} from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { toast } from 'sonner';
import { PDFViewer, PDFDownloadLink } from '@react-pdf/renderer';
import DocumentPDF from '@/components/documents/DocumentPDF';
import { useClients, useCreateDocument, useServices } from '@/hooks/use-api';
import { IClient, IServiceItem, IService } from '@/types';
import { api, type GeneratorDraft } from '@/lib/api';

const DOC_TYPES = ['Orçamento', 'OS', 'Recibo'] as const;
type DocType = (typeof DOC_TYPES)[number];

// How long to wait after the last change before autosaving the draft.
const AUTOSAVE_DELAY_MS = 1000;

type DraftStatus = 'idle' | 'saving' | 'saved' | 'error';

const Generator = () => {
  const navigate = useNavigate();
  const user = useUser();
  const { fetchMe } = useAuthActions();

  const { data: clients = [], isLoading: isLoadingClients } = useClients();
  const { data: catalog = [], isLoading: isLoadingCatalog } = useServices();
  const createDocument = useCreateDocument();

  const [step, setStep] = useState(1);
  const [selectedClient, setSelectedClient] = useState<IClient | null>(null);
  // ?tipo=Recibo (vindo dos atalhos do Início) já abre com o tipo escolhido.
  // Um rascunho restaurado continua tendo prioridade.
  const [searchParams] = useSearchParams();
  const tipoParam = searchParams.get('tipo') as DocType | null;
  const [docType, setDocType] = useState<DocType>(
    tipoParam && DOC_TYPES.includes(tipoParam) ? tipoParam : 'Orçamento',
  );
  const [selectedServices, setSelectedServices] = useState<IServiceItem[]>([]);
  const [isClientPopoverOpen, setIsClientPopoverOpen] = useState(false);

  // --- Draft autosave ---
  // The wizard state is saved on the server as a draft (not a document: no
  // number, doesn't count against the monthly limit), so closing the tab or
  // switching devices mid-wizard doesn't lose the work. Saving the document
  // (or "Descartar") removes the draft.
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftStatus, setDraftStatus] = useState<DraftStatus>('idle');
  const [draftSavedAt, setDraftSavedAt] = useState<Date | null>(null);
  const lastSavedRef = useRef<string | null>(null); // serialized draft as last sent
  const pendingRef = useRef<GeneratorDraft | null>(null); // changed, not sent yet
  const inFlightRef = useRef<Promise<unknown> | null>(null);
  const finishingRef = useRef(false); // true while/after "Finalizar e Salvar"

  // Restore the draft (if any) when the wizard opens.
  useEffect(() => {
    let cancelled = false;
    api.documents
      .getDraft()
      .then(({ draft }) => {
        const content = draft?.content;
        if (cancelled || !content?.client) return;

        const services = Array.isArray(content.services) ? content.services : [];
        const restored: GeneratorDraft = {
          client: content.client,
          docType: DOC_TYPES.includes(content.docType) ? content.docType : 'Orçamento',
          services,
          step: Math.min(4, Math.max(1, Math.floor(Number(content.step)) || 1)),
        };
        setSelectedClient(restored.client);
        setDocType(restored.docType);
        setSelectedServices(restored.services);
        setStep(restored.step);
        lastSavedRef.current = JSON.stringify(restored);
        setDraftSavedAt(new Date(draft.updatedAt));
        setDraftStatus('saved');
        toast.info('Rascunho restaurado. Continue de onde parou.');
      })
      .catch(() => {
        // No draft / offline: just start an empty wizard.
      })
      .finally(() => {
        if (!cancelled) setDraftLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sendDraft = useCallback((draft: GeneratorDraft) => {
    pendingRef.current = null;
    const serialized = JSON.stringify(draft);
    setDraftStatus('saving');
    const request = api.documents
      .saveDraft(draft)
      .then(({ updatedAt }) => {
        lastSavedRef.current = serialized;
        setDraftSavedAt(new Date(updatedAt));
        setDraftStatus('saved');
      })
      .catch(() => setDraftStatus('error'))
      .finally(() => {
        if (inFlightRef.current === request) inFlightRef.current = null;
      });
    inFlightRef.current = request;
  }, []);

  // Autosave, debounced, whenever the wizard state changes. Nothing is saved
  // before a client is chosen — until then there is nothing worth keeping.
  useEffect(() => {
    if (!draftLoaded || !selectedClient || finishingRef.current) return;

    const draft: GeneratorDraft = { step, docType, client: selectedClient, services: selectedServices };
    if (JSON.stringify(draft) === lastSavedRef.current) return;

    pendingRef.current = draft;
    const timer = setTimeout(() => {
      if (!finishingRef.current) sendDraft(draft);
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draftLoaded, step, docType, selectedClient, selectedServices, sendDraft]);

  // Leaving the page inside the debounce window: send the last change now.
  useEffect(() => {
    return () => {
      if (pendingRef.current && !finishingRef.current) {
        api.documents.saveDraft(pendingRef.current).catch(() => undefined);
      }
    };
  }, []);

  const resetWizard = () => {
    pendingRef.current = null;
    lastSavedRef.current = null;
    setStep(1);
    setSelectedClient(null);
    setDocType('Orçamento');
    setSelectedServices([]);
    setDraftStatus('idle');
    setDraftSavedAt(null);
  };

  const discardDraft = async () => {
    resetWizard();
    try {
      await inFlightRef.current;
      await api.documents.deleteDraft();
      toast.success('Rascunho descartado.');
    } catch {
      toast.error('Não foi possível descartar o rascunho.');
    }
  };

  // Stepper logic
  const nextStep = () => {
    setStep((s) => Math.min(s + 1, 4));
  };
  const prevStep = () => setStep((s) => Math.max(s - 1, 1));

  const totalValue = selectedServices.reduce((acc, curr) => acc + curr.price * curr.quantity, 0);

  // Documentos restantes no mês (null = ilimitado, ex.: Empresarial).
  const remainingDocs = remainingDocumentsOf(user);

  const addService = (service: IService) => {
    setSelectedServices(prev => {
      const exists = prev.find(s => s.id === service.id);
      if (exists) {
        return prev.map(s => s.id === service.id ? { ...s, quantity: s.quantity + 1 } : s);
      }
      return [...prev, { id: service.id, name: service.name, price: service.default_price, quantity: 1 }];
    });
    toast.success('Serviço adicionado');
  };

  const removeService = (id: string) => {
    setSelectedServices(prev => prev.filter(s => s.id !== id));
  };

  const updateQuantity = (id: string, qty: number) => {
    if (qty < 1) return;
    setSelectedServices(prev => prev.map(s => s.id === id ? { ...s, quantity: qty } : s));
  };

  const handleFinish = async () => {
    if (!selectedClient) return;

    // Stop autosaving and let any in-flight save land first: the backend
    // deletes the draft when the document is created, and a late save would
    // otherwise bring it back.
    finishingRef.current = true;
    pendingRef.current = null;
    await inFlightRef.current;

    try {
      await createDocument.mutateAsync({
        type: docType,
        clientId: selectedClient.id,
        clientName: selectedClient.name,
        value: totalValue,
        items: selectedServices,
        status: 'Pendente',
        clientDataSnapshot: selectedClient
      });

      // Re-sync user from backend so monthlyUsage (and the remaining-docs
      // counter) reflects the document just created.
      await fetchMe();

      toast.success('Documento salvo e registrado com sucesso!');
      resetWizard();
      navigate('/app/documentos');
    } catch (error: any) {
      // Not saved: keep the wizard (and its draft) and resume autosaving.
      finishingRef.current = false;
      toast.error(error.message || 'Erro ao salvar documento');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Steps Indicator */}
      <div className="flex items-center justify-between mb-8 px-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <div className={cn(
              "h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm border-2 transition-all",
              step === i ? "bg-primary text-white border-primary" :
                step > i ? "bg-primary/20 text-primary border-primary/20" : "bg-white text-muted-foreground border-border"
            )}>
              {step > i ? <Check className="h-5 w-5" /> : i}
            </div>
            <span className={cn("text-xs font-medium", step >= i ? "text-primary" : "text-muted-foreground")}>
              {i === 1 ? 'Cliente' : i === 2 ? 'Tipo' : i === 3 ? 'Serviços' : 'Finalizar'}
            </span>
          </div>
        ))}
      </div>

      {selectedClient && draftStatus !== 'idle' && (
        <div className="mx-4 -mt-4 flex items-center justify-between gap-4 text-xs text-muted-foreground" aria-live="polite">
          <span className="flex items-center gap-1.5">
            {draftStatus === 'saving' && <><Loader2 className="h-3 w-3 animate-spin" /> Salvando rascunho…</>}
            {draftStatus === 'saved' && draftSavedAt && (
              <><Check className="h-3 w-3 text-primary" /> Rascunho salvo às {draftSavedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</>
            )}
            {draftStatus === 'error' && (
              <span className="text-amber-600">Não foi possível salvar o rascunho. Tentaremos de novo na próxima alteração.</span>
            )}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={discardDraft}
            disabled={createDocument.isPending}
          >
            Descartar rascunho
          </Button>
        </div>
      )}

      {isFreePlan(user) && remainingDocs !== null && (
        <div className="mb-6 mx-4 p-4 bg-muted border border-border rounded-xl flex items-center justify-between animate-in fade-in slide-in-from-top-4 duration-500">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Você está no Plano Gratuito</p>
              <p className="text-xs text-primary">Você ainda pode criar <span className="font-bold">{remainingDocs} {remainingDocs === 1 ? 'documento' : 'documentos'}</span> este mês.</p>
            </div>
          </div>
          <Button variant="outline" size="sm" className="bg-white border-border text-primary hover:bg-muted hover:text-primary h-8 text-xs font-bold" onClick={() => navigate('/app/assinatura')}>
            Escolher Plano
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            {step === 1 && "Selecione o Cliente"}
            {step === 2 && "Tipo de Documento"}
            {step === 3 && "Adicionar Serviços"}
            {step === 4 && "Preview e Conclusão"}
          </CardTitle>
        </CardHeader>
        <CardContent className="min-h-[300px]">
          {/* Step 1: Select Client */}
          {step === 1 && (
            <div className="space-y-4">
              <Label>Buscar Cliente</Label>
              <Popover open={isClientPopoverOpen} onOpenChange={setIsClientPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    disabled={isLoadingClients}
                    aria-expanded={isClientPopoverOpen}
                    className="w-full justify-between h-12 text-lg"
                  >
                    {isLoadingClients ? (
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
                      </div>
                    ) : selectedClient ? selectedClient.name : "Selecione um cliente..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Digite o nome..." />
                    <CommandList>
                      <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
                      <CommandGroup>
                        {clients.map((client) => (
                          <CommandItem
                            key={client.id}
                            value={client.name}
                            onSelect={() => {
                              setSelectedClient(client);
                              setIsClientPopoverOpen(false);
                            }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", selectedClient?.id === client.id ? "opacity-100" : "opacity-0")} />
                            {client.name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>

              {selectedClient && (
                <div className="p-4 bg-muted/60 rounded-lg border border-border animate-in fade-in slide-in-from-top-2">
                  <p className="font-semibold text-primary">{selectedClient.name}</p>
                  <p className="text-sm text-muted-foreground">{selectedClient.document}</p>
                  <p className="text-sm text-muted-foreground">{selectedClient.phone}</p>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Document Type */}
          {step === 2 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {DOC_TYPES.map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => setDocType(type)}
                  aria-pressed={docType === type}
                  className={cn(
                    "p-6 rounded-lg border-2 transition-[background-color,border-color,transform] active:scale-[0.99] flex flex-col items-center gap-4 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    docType === type ? "border-primary bg-primary/5" : "border-border hover:border-primary/40 hover:bg-accent/50"
                  )}
                >
                  <div className={cn("p-4 rounded-full transition-colors", docType === type ? "bg-primary text-white" : "bg-muted")}>
                    <FileText className="h-8 w-8" />
                  </div>
                  <span className="text-lg font-bold">{type === 'OS' ? 'Ordem de serviço' : type}</span>
                </button>
              ))}
            </div>
          )}

          {/* Step 3: Add Services */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="flex flex-col gap-4">
                <Label>Adicionar do Catálogo</Label>
                <div className="flex flex-wrap gap-2">
                  {catalog.map((item) => (
                    <Button key={item.id} variant="outline" size="sm" onClick={() => addService(item)}>
                      <Plus className="h-3 w-3 mr-1" /> {item.name}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <Label>Serviços Selecionados</Label>
                {selectedServices.length > 0 ? (
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/60">
                        <tr>
                          <th className="text-left p-3">Descrição</th>
                          <th className="text-center p-3">Qtd</th>
                          <th className="text-right p-3">Preço</th>
                          <th className="p-3"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {selectedServices.map((s) => (
                          <tr key={s.id}>
                            <td className="p-3 font-medium">{s.name}</td>
                            <td className="p-3">
                              <div className="flex items-center justify-center gap-2">
                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => updateQuantity(s.id, s.quantity - 1)}>-</Button>
                                <span>{s.quantity}</span>
                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => updateQuantity(s.id, s.quantity + 1)}>+</Button>
                              </div>
                            </td>
                            <td className="p-3 text-right">R$ {(s.price * s.quantity).toFixed(2)}</td>
                            <td className="p-3 text-right">
                              <Button variant="ghost" size="icon" className="text-red-500 h-8 w-8" onClick={() => removeService(s.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-muted/60 font-bold">
                        <tr>
                          <td colSpan={2} className="p-3 text-right">TOTAL</td>
                          <td className="p-3 text-right text-primary">R$ {totalValue.toFixed(2)}</td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <div className="text-center p-8 border-2 border-dashed rounded-lg text-muted-foreground">
                    Selecione serviços acima para começar
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Preview and Finish */}
          {step === 4 && (
            <div className="space-y-4 h-[600px] flex flex-col">
              <div className="bg-muted rounded-lg flex-1 overflow-hidden border">
                <PDFViewer width="100%" height="100%" showToolbar={false} className="border-none">
                  <DocumentPDF
                    plan={user?.plan}
                    company={{
                      name: user?.company_name || 'Minha Empresa',
                      document: user?.document || '00.000.000/0001-00',
                      phone: user?.phone || '(11) 9999-9999',
                      address: user?.address || 'Rua Principal, 123 - Cidade/UF',
                      logoUrl: user?.logoUrl
                    }}
                    client={{
                      name: selectedClient?.name || 'Cliente Genérico',
                      document: selectedClient?.document || 'N/A',
                      phone: selectedClient?.phone || 'N/A',
                      address: selectedClient?.address || 'N/A'
                    }}
                    docType={docType}
                    services={selectedServices}
                    total={totalValue}
                    date={new Date().toLocaleDateString('pt-BR')}
                    primaryColor={user?.brandColor}
                  />
                </PDFViewer>
              </div>
              <div className="flex gap-4">
                <PDFDownloadLink
                  document={
                    <DocumentPDF
                      plan={user?.plan}
                      company={{
                        name: user?.company_name || 'Minha Empresa',
                        document: user?.document || '00.000.000/0001-00',
                        phone: user?.phone || '(11) 9999-9999',
                        address: user?.address || 'Rua Principal, 123 - Cidade/UF',
                        logoUrl: user?.logoUrl
                      }}
                      client={{
                        name: selectedClient?.name || 'Cliente Genérico',
                        document: selectedClient?.document || 'N/A',
                        phone: selectedClient?.phone || 'N/A',
                        address: selectedClient?.address || 'N/A'
                      }}
                      docType={docType}
                      services={selectedServices}
                      total={totalValue}
                      date={new Date().toLocaleDateString('pt-BR')}
                      primaryColor={user?.brandColor}
                    />
                  }
                  fileName={`doc_${Date.now()}.pdf`}
                  className="flex-1"
                >
                  {({ loading }) => (
                    <Button variant="outline" className="w-full gap-2" disabled={loading}>
                      <Download className="h-4 w-4" /> Baixar PDF
                    </Button>
                  )}
                </PDFDownloadLink>
                <Button className="flex-1 gap-2" onClick={handleFinish} disabled={createDocument.isPending}>
                  {createDocument.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Finalizar e Salvar
                </Button>
              </div>
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-between border-t p-4 pt-6">
          <Button
            variant="ghost"
            onClick={prevStep}
            disabled={step === 1 || createDocument.isPending}
            className="gap-1 px-4"
          >
            <ArrowLeft className="h-4 w-4" /> Anterior
          </Button>

          {step < 4 && (
            <Button
              onClick={nextStep}
              disabled={step === 1 && !selectedClient}
              className="gap-1 px-6 font-bold"
            >
              Próximo <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
};

export default Generator;
