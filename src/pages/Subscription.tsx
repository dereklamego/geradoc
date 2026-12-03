import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useUser, useAuthActions } from "@/store/useAppStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Check, CheckCircle2, Sparkles, Zap, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { DowngradeDialog } from "@/components/subscription/DowngradeDialog";
import { SubscriptionStatusCard } from "@/components/subscription/SubscriptionStatusCard";
import { BillingCycle, PLANS, PlanId, planChoice, toPlanId } from "@/lib/plans";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const PAID_STATUSES = ["active", "trialing", "past_due"];

const cycleLabels: Record<BillingCycle, string> = {
  monthly: "Mensal",
  quarterly: "Trimestral",
  yearly: "Anual",
};

const cycleDiscount: Record<BillingCycle, string | null> = {
  monthly: null,
  quarterly: "Economize 10%",
  yearly: "Economize 20%",
};

// Prices per cycle (display only — real price comes from Stripe)
const planPrices: Record<string, Record<BillingCycle, string>> = {
  PROFISSIONAL: {
    monthly: "R$ 29,90",
    quarterly: "R$ 26,90",
    yearly: "R$ 23,90",
  },
  EMPRESARIAL: {
    monthly: "R$ 79,90",
    quarterly: "R$ 71,90",
    yearly: "R$ 63,90",
  },
};

const Subscription = () => {
  const user = useUser();
  const { fetchMe } = useAuthActions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [changingTo, setChangingTo] = useState<string | null>(null);
  const [downgradeTarget, setDowngradeTarget] = useState<PlanId | null>(null);
  const [upgradeTarget, setUpgradeTarget] = useState<PlanId | null>(null);
  const [pendingActivation, setPendingActivation] = useState(false);
  const handledQueryRef = useRef(false);

  const currentPlanId = toPlanId(user?.plan);
  const hasPaidPlan = currentPlanId !== 'FREE';

  // A paid Stripe subscription changes plan on that subscription
  // (/payments/change-plan), never through a new checkout.
  const subscription = user?.subscription;
  const stripeManaged = !!subscription && PAID_STATUSES.includes(subscription.status) && hasPaidPlan;
  const currentCycle: BillingCycle | null = stripeManaged ? subscription?.billingCycle ?? null : null;

  // Open the page on the subscriber's own cycle.
  const cycleInitRef = useRef(false);
  useEffect(() => {
    if (cycleInitRef.current || !currentCycle) return;
    cycleInitRef.current = true;
    setBillingCycle(currentCycle);
  }, [currentCycle]);

  const choiceFor = (planId: PlanId) =>
    planChoice({ plan: currentPlanId, cycle: currentCycle }, { plan: planId, cycle: billingCycle });

  const actionFor = (planId: PlanId) => {
    const choice = choiceFor(planId);
    if (choice === "current") return planId === "FREE" ? "Plano Atual" : "Plano Ativo";
    if (planId === currentPlanId) {
      return choice === "upgrade" ? `Mudar para ${cycleLabels[billingCycle].toLowerCase()}` : `Agendar ${cycleLabels[billingCycle].toLowerCase()}`;
    }
    if (choice === "downgrade") return "Fazer downgrade";
    return hasPaidPlan ? "Fazer upgrade" : "Assinar agora";
  };

  // Handle Stripe Checkout return (success/canceled query params)
  useEffect(() => {
    if (handledQueryRef.current) return;
    const success = searchParams.get('success') === 'true';
    const canceled = searchParams.get('canceled') === 'true';
    if (!success && !canceled) return;
    handledQueryRef.current = true;

    if (canceled) {
      toast.info('Pagamento cancelado.');
      setSearchParams({}, { replace: true });
      return;
    }

    if (success) {
      toast.success('Pagamento confirmado! Ativando seu plano...');
      setPendingActivation(true);
      let attempts = 0;
      const interval = setInterval(async () => {
        attempts++;
        await fetchMe();
        if (attempts >= 5) {
          clearInterval(interval);
          setPendingActivation(false);
          setSearchParams({}, { replace: true });
        }
      }, 1500);
      return () => clearInterval(interval);
    }
  }, [searchParams, setSearchParams, fetchMe]);

  // When plan flips while pendingActivation is on, dismiss it
  useEffect(() => {
    if (pendingActivation && currentPlanId !== 'FREE') {
      setPendingActivation(false);
      toast.success(`Plano ${currentPlanId.toLowerCase()} ativado!`);
    }
  }, [currentPlanId, pendingActivation]);

  const plans = [
    {
      id: "FREE",
      name: "Gratuito",
      description: "Para quem está começando",
      price: "Grátis",
      period: null,
      icon: null,
      features: [
        "2 documentos por mês",
        "Marca d'água MestreDocs",
        "Modelos básicos",
      ],
      current: choiceFor("FREE") === "current",
      action: actionFor("FREE"),
      popular: false,
    },
    {
      id: "PROFISSIONAL",
      name: "Profissional",
      description: "Ideal para autônomos e freelancers",
      price: planPrices.PROFISSIONAL[billingCycle],
      period: "/mês",
      icon: Zap,
      features: [
        "30 documentos por mês",
        "Sem marca d'água",
        "Todos os modelos",
        "Personalização de logo",
        "Suporte prioritário",
      ],
      popular: true,
      current: choiceFor("PROFISSIONAL") === "current",
      action: actionFor("PROFISSIONAL"),
    },
    {
      id: "EMPRESARIAL",
      name: "Empresarial",
      description: "Para pequenas empresas e equipes",
      price: planPrices.EMPRESARIAL[billingCycle],
      period: "/mês",
      icon: Building2,
      features: [
        "Documentos ilimitados",
        "Sem marca d'água",
        "Todos os modelos",
        "Múltiplos usuários",
        "Relatórios avançados",
        "Gerente de conta dedicado",
      ],
      popular: false,
      current: choiceFor("EMPRESARIAL") === "current",
      action: actionFor("EMPRESARIAL"),
    },
  ];

  // Downgrade (confirmed in DowngradeDialog) or upgrade (confirmed in the
  // upgrade dialog) of a paid Stripe subscription.
  const changeStripePlan = async (planId: PlanId) => {
    setChangingTo(planId);
    try {
      const result = await api.payments.changePlan(planId, billingCycle);
      await fetchMe();
      const fmt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
      if (result.kind === 'upgraded') {
        toast.success(`Plano ${PLANS[planId].label} ativado! A diferença proporcional foi cobrada no seu cartão.`);
      } else if (result.kind === 'scheduled') {
        toast.success(`Troca para ${PLANS[planId].label} (${cycleLabels[billingCycle].toLowerCase()}) agendada para ${fmt(result.effectiveAt)}.`);
      } else if (result.kind === 'cancel-scheduled') {
        toast.success(`Assinatura cancelada. Você mantém o plano até ${fmt(result.effectiveAt)}.`);
      } else {
        toast.success('Plano mantido.');
      }
    } catch (err) {
      const e = err as { body?: { message?: string }; message?: string };
      toast.error(e?.body?.message || e?.message || 'Erro ao alterar plano.');
    } finally {
      setChangingTo(null);
      setDowngradeTarget(null);
      setUpgradeTarget(null);
    }
  };

  const applyPlanChange = async (planId: PlanId) => {
    if (stripeManaged) return changeStripePlan(planId);
    setChangingTo(planId);
    try {
      const result = await api.auth.changePlan(planId);
      await fetchMe();
      if (result.kind === 'scheduled-downgrade' && result.scheduledPlanChangeAt) {
        const date = new Date(result.scheduledPlanChangeAt).toLocaleDateString('pt-BR');
        toast.success(`Downgrade agendado para ${date}.`);
      } else if (result.kind === 'immediate-upgrade') {
        toast.success(`Plano ${planId.toLowerCase()} ativado!`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao alterar plano.');
    } finally {
      setChangingTo(null);
      setDowngradeTarget(null);
    }
  };

  const startCheckout = async (planId: PlanId) => {
    setChangingTo(planId);
    try {
      const { url } = await api.payments.createCheckout(planId, billingCycle);
      window.location.href = url;
    } catch (err: any) {
      toast.error(err?.body?.message || err?.message || 'Erro ao iniciar checkout.');
      setChangingTo(null);
    }
  };

  const handleSubscribe = (planId: PlanId) => {
    const choice = choiceFor(planId);
    if (choice === "current") return;
    if (choice === "downgrade") {
      // Confirmation modal; applied at the end of the period.
      setDowngradeTarget(planId);
      return;
    }
    // Upgrade: subscribers change the existing subscription (confirm first,
    // it charges now); everyone else goes to Stripe Checkout.
    if (stripeManaged) {
      setUpgradeTarget(planId);
      return;
    }
    startCheckout(planId);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      <div>
        <h2 className="sr-only">Minha Assinatura</h2>
        <p className="text-muted-foreground mt-1">
          Veja seu plano atual e as opções para crescer seu negócio.
        </p>
      </div>

      {pendingActivation && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          ⏳ Pagamento confirmado, aguardando ativação… O plano será atualizado em instantes.
        </div>
      )}

      {/* Status do plano (fonte da verdade) */}
      <SubscriptionStatusCard showPlanCTA={false} />

      <div className="border-t pt-6">
        <h3 className="text-xl font-bold tracking-tight mb-1">Comparar planos</h3>
        <p className="text-sm text-muted-foreground">Faça upgrade para liberar mais documentos e recursos.</p>
      </div>

      {/* Billing cycle toggle */}
      <div className="flex items-center justify-center">
        <div className="inline-flex items-center bg-muted rounded-xl p-1 gap-1">
          {(["monthly", "quarterly", "yearly"] as BillingCycle[]).map((cycle) => (
            <button
              key={cycle}
              onClick={() => setBillingCycle(cycle)}
              className={`relative px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${
                billingCycle === cycle
                  ? "bg-background shadow text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {cycleLabels[cycle]}
              {cycleDiscount[cycle] && billingCycle === cycle && (
                <span className="absolute -top-2 -right-2 bg-primary text-white text-xs font-bold px-1.5 py-0.5 rounded-full leading-none">
                  {cycleDiscount[cycle]}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Plans grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
        {plans.map((plan) => (
          <Card
            key={plan.id}
            className={`relative flex flex-col border-2 transition-all duration-300 ${
              plan.current
                ? "border-primary bg-muted ring-2 ring-primary/30 md:-translate-y-2"
                : plan.popular
                  ? "border-primary md:-translate-y-2"
                  : "border-border"
            }`}
          >
            {plan.current && (
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-primary text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 whitespace-nowrap">
                <CheckCircle2 className="h-3 w-3" /> Plano Atual
              </div>
            )}
            {!plan.current && plan.popular && (
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-primary text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 whitespace-nowrap">
                <Sparkles className="h-3 w-3" /> Mais Escolhido
              </div>
            )}

            <CardHeader className="text-center pt-8">
              {plan.icon && (
                <div className="mx-auto mb-2 h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <plan.icon className="h-5 w-5 text-primary" />
                </div>
              )}
              <CardTitle className="text-xl font-bold">{plan.name}</CardTitle>
              <CardDescription className="text-sm mt-1">{plan.description}</CardDescription>
              <div className="mt-4">
                <span className="text-4xl font-bold">{plan.price}</span>
                {plan.period && (
                  <span className="text-muted-foreground text-sm font-normal">{plan.period}</span>
                )}
              </div>
              {billingCycle !== "monthly" && plan.id !== "FREE" && (
                <Badge variant="outline" className="mx-auto mt-2 text-primary border-primary bg-muted text-xs">
                  {cycleDiscount[billingCycle]}
                </Badge>
              )}
            </CardHeader>

            <CardContent className="flex flex-col flex-1 space-y-6">
              <ul className="space-y-3 flex-1">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-3 text-sm text-muted-foreground">
                    <div className="h-5 w-5 rounded-full bg-accent flex items-center justify-center flex-shrink-0">
                      <Check className="h-3 w-3 text-primary" />
                    </div>
                    {feature}
                  </li>
                ))}
              </ul>

              <Button
                onClick={() => handleSubscribe(plan.id as PlanId)}
                disabled={plan.current || changingTo !== null}
                className="w-full font-bold h-11"
                variant={plan.popular ? "default" : "outline"}
              >
                {changingTo === plan.id ? 'Processando...' : plan.action}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {downgradeTarget && (
        <DowngradeDialog
          open={!!downgradeTarget}
          onOpenChange={(open) => !open && setDowngradeTarget(null)}
          currentPlan={currentPlanId}
          targetPlan={downgradeTarget}
          monthlyUsage={user?.billing?.monthlyUsage ?? 0}
          currentPeriodEnd={(stripeManaged ? subscription?.currentPeriodEnd : user?.billing?.currentPeriodEnd) ?? new Date(Date.now() + 30 * 86400000).toISOString()}
          onConfirm={() => applyPlanChange(downgradeTarget)}
          confirming={changingTo === downgradeTarget}
        />
      )}

      <AlertDialog open={!!upgradeTarget} onOpenChange={(open) => !open && changingTo === null && setUpgradeTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {upgradeTarget && `Mudar para ${PLANS[upgradeTarget].label} (${cycleLabels[billingCycle].toLowerCase()})?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              A mudança vale agora. Cobramos hoje, no cartão da assinatura, só a diferença proporcional
              ao tempo que falta no período atual. As próximas cobranças já vêm com o novo valor.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={changingTo !== null}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={changingTo !== null}
              onClick={(e) => {
                e.preventDefault();
                if (upgradeTarget) changeStripePlan(upgradeTarget);
              }}
            >
              {changingTo ? 'Processando...' : 'Confirmar e pagar a diferença'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Subscription;
