"use client";

import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useActorId } from '@/hooks/useActorId';
import { tradingApi, type TradingDisputeModel, type TradingTransactionModel } from '@collexionis/lib';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

export default function Page() {
  const { actorId, authUserId, isLoading: actorLoading } = useActorId();
  const systemActorId = actorId || authUserId;

  const [tab, setTab] = useState<'transactions' | 'disputes'>('disputes');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [transactions, setTransactions] = useState<TradingTransactionModel[]>([]);
  const [disputes, setDisputes] = useState<TradingDisputeModel[]>([]);
  const [notesByDisputeId, setNotesByDisputeId] = useState<Record<string, string>>({});
  const [busyDisputeId, setBusyDisputeId] = useState<string | null>(null);

  const fetchData = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setIsLoading(true);
      else setIsRefreshing(true);

      setError(null);
      setSuccess(null);

      const [rawTransactions, rawDisputes] = await Promise.all([
        tradingApi.getAdminTransactionsModel().catch(() => []),
        tradingApi.getAdminDisputesModel().catch(() => []),
      ]);

      setTransactions(rawTransactions);
      setDisputes(rawDisputes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar panel SYSTEM de transacciones');
    } finally {
      if (mode === 'initial') setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!actorLoading) {
      void fetchData('initial');
    }
  }, [actorLoading, fetchData]);

  const resolveDispute = useCallback(
    async (disputeId: string, action: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT') => {
      if (!systemActorId) {
        setError('No se encontró actor SYSTEM para resolver la disputa.');
        return;
      }
      const notes = notesByDisputeId[disputeId];
      setBusyDisputeId(disputeId);
      try {
        await tradingApi.resolveDisputeAsSystem(disputeId, systemActorId, action, notes);
        setSuccess('Disputa resuelta desde SYSTEM.');
        await fetchData('refresh');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo resolver la disputa');
      } finally {
        setBusyDisputeId(null);
      }
    },
    [systemActorId, notesByDisputeId, fetchData],
  );

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="SYSTEM · Transactions"
        subtitle="Monitoreo global de transacciones y resolución operativa de disputas."
        showChecklist={false}
      />

      {error ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      ) : null}

      {isLoading ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[260px]">
          <BrandedLoader size="sm" />
        </div>
      ) : (
        <div className="px-4 md:px-6">
          <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
            <TabsList>
              <TabsTrigger value="disputes">Disputas ({disputes.length})</TabsTrigger>
              <TabsTrigger value="transactions">Transacciones ({transactions.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="disputes">
              {disputes.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
                  No hay disputas registradas.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {disputes.map((dispute) => {
                    const busy = busyDisputeId === dispute.id;
                    const isOpen = dispute.status === 'OPEN';

                    return (
                      <Card key={dispute.id} className="bg-background/10 border border-border/25 shadow-none">
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm font-medium text-foreground/90 inline-flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4 text-amber-300" />
                              {dispute.status}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {new Date(dispute.createdAt).toLocaleString()}
                            </div>
                          </div>

                          <div className="text-sm text-muted-foreground">{dispute.reason}</div>
                          <div className="text-xs text-muted-foreground">Tx: {dispute.transactionId}</div>

                          {isOpen ? (
                            <div className="space-y-2">
                              <Input
                                placeholder="Notas de resolución"
                                value={notesByDisputeId[dispute.id] || ''}
                                onChange={(event) =>
                                  setNotesByDisputeId((prev) => ({ ...prev, [dispute.id]: event.target.value }))
                                }
                              />
                              <div className="grid gap-2 md:grid-cols-3">
                                <Button variant="outline" onClick={() => void resolveDispute(dispute.id, 'RESUME')} disabled={busy}>
                                  Reanudar
                                </Button>
                                <Button
                                  variant="outline"
                                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                                  onClick={() => void resolveDispute(dispute.id, 'CANCEL_TRANSACTION')}
                                  disabled={busy}
                                >
                                  Cancelar transacción
                                </Button>
                                <Button
                                  variant="outline"
                                  className="border-amber-400/40 text-amber-300 hover:bg-amber-500/10"
                                  onClick={() => void resolveDispute(dispute.id, 'REJECT')}
                                  disabled={busy}
                                >
                                  Rechazar disputa
                                </Button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="transactions">
              {transactions.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
                  No hay transacciones registradas.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {transactions.map((transaction) => (
                    <Card key={transaction.id} className="bg-background/10 border border-border/25 shadow-none">
                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm font-medium text-foreground/90 inline-flex items-center gap-2">
                            <ShieldAlert className="h-4 w-4 text-cyan-300" />
                            {transaction.type} · {transaction.status}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(transaction.createdAt).toLocaleString()}
                          </div>
                        </div>

                        <div className="text-xs text-muted-foreground">
                          Initiator: {transaction.initiatorUserId} · Counterparty: {transaction.counterpartyUserId}
                        </div>

                        <div className="text-xs text-muted-foreground">
                          Transfers: {transaction.transfers?.length || 0} · Disputes: {transaction.disputes?.length || 0}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      )}
    </section>
  );
}
