import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { ArrowLeft, Phone, MapPin, Mail, Clock, FileText, Loader2 } from 'lucide-react';
import { useClient, useClientDocuments } from '@/hooks/use-api';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const formatDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const formatDocNumber = (n?: number) => (n != null ? String(n).padStart(4, '0') : '—');

const ClientDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();

    const { data: client, isLoading: isLoadingClient, isError: clientNotFound } = useClient(id);
    const { data: history, isLoading: isLoadingHistory, isError: historyFailed } = useClientDocuments(id);

    const documents = history?.items ?? [];
    const summary = history?.summary;

    const backButton = (
        <Button variant="ghost" onClick={() => navigate('/app/clientes')} className="gap-2 -ml-2">
            <ArrowLeft className="h-4 w-4" /> Voltar para lista
        </Button>
    );

    if (isLoadingClient) {
        return (
            <div className="space-y-6">
                {backButton}
                <div className="flex justify-center py-24">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
            </div>
        );
    }

    if (clientNotFound || !client) {
        return (
            <div className="space-y-6">
                {backButton}
                <Card>
                    <CardContent className="py-16 text-center text-muted-foreground">
                        Cliente não encontrado. Ele pode ter sido excluído.
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {backButton}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-1">
                    <CardHeader>
                        <CardTitle className="text-xl">Dados do Cliente</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <p className="text-sm text-muted-foreground">Nome / Razão Social</p>
                            <p className="font-semibold">{client.name}</p>
                        </div>
                        <div className="flex gap-4">
                            <div className="flex-1">
                                <p className="text-sm text-muted-foreground">Tipo</p>
                                <p>{client.type}</p>
                            </div>
                            <div className="flex-[2]">
                                <p className="text-sm text-muted-foreground">Documento</p>
                                <p>{client.document || 'Não informado'}</p>
                            </div>
                        </div>
                        {client.phone && (
                            <div className="flex items-center gap-2">
                                <Phone className="h-4 w-4 text-muted-foreground" />
                                <span>{client.phone}</span>
                            </div>
                        )}
                        {client.email && (
                            <div className="flex items-center gap-2">
                                <Mail className="h-4 w-4 text-muted-foreground" />
                                <span className="text-sm break-all">{client.email}</span>
                            </div>
                        )}
                        {client.address && (
                            <div className="flex items-start gap-2">
                                <MapPin className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                                <span className="text-sm">{client.address}</span>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <div className="lg:col-span-2 space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Card>
                            <CardContent className="pt-6">
                                <p className="text-sm text-muted-foreground">Documentos gerados</p>
                                <p className="text-2xl font-bold tabular-nums">{summary ? summary.total : '—'}</p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <p className="text-sm text-muted-foreground">Recebido (recibos)</p>
                                <p className="text-2xl font-bold tabular-nums">
                                    {summary ? currency.format(summary.received) : '—'}
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <p className="text-sm text-muted-foreground">Último documento</p>
                                <p className="text-2xl font-bold tabular-nums">
                                    {summary?.lastDocumentAt ? formatDate(summary.lastDocumentAt) : '—'}
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <CardTitle className="text-xl">Histórico de Documentos</CardTitle>
                            <Clock className="h-5 w-5 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="rounded-md border overflow-hidden">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/60">
                                            <TableHead className="w-[80px]">Nº</TableHead>
                                            <TableHead>Tipo</TableHead>
                                            <TableHead>Data</TableHead>
                                            <TableHead>Valor</TableHead>
                                            <TableHead>Status</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {isLoadingHistory ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="h-24 text-center">
                                                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
                                                </TableCell>
                                            </TableRow>
                                        ) : historyFailed ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                                    Não foi possível carregar o histórico. Tente recarregar a página.
                                                </TableCell>
                                            </TableRow>
                                        ) : documents.length > 0 ? (
                                            documents.map((doc) => (
                                                <TableRow key={doc.id}>
                                                    <TableCell className="font-medium tabular-nums">
                                                        {formatDocNumber(doc.documentNumber)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-2">
                                                            <FileText className="h-4 w-4 text-primary" />
                                                            {doc.type === 'OS' ? 'Ordem de Serviço' : doc.type}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>{formatDate(doc.date)}</TableCell>
                                                    <TableCell className="tabular-nums">
                                                        {currency.format(Number(doc.value) || 0)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant="secondary">{doc.status}</Badge>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                                    Nenhum documento gerado para este cliente ainda.
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
};

export default ClientDetails;
