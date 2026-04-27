"use client";

import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useActorId } from '@/hooks/useActorId';
import { tradingApi, type TradingDisputeModel, type TradingTransactionModel, type TradingTransferModel } from '@collexionis/lib';
import { AlertTriangle, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

export default function TransactionsPage() {
  const { actorId, authUserId, isLoading: actorLoading } = useActorId();
  const userId = actorId || authUserId;

  const [tab, setTab] = useState<'transactions' | 'transfers' | 'disputes'>('transactions');
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [transactions, setTransactions] = useState<TradingTransactionModel[]>([]);
  const [transfers, setTransfers] = useState<TradingTransferModel[]>([]);
  const [disputes, setDisputes] = useState<TradingDisputeModel[]>([]);

  const [busyTransactionId, setBusyTransactionId] = useState<string | null>(null);
  const [busyDisputeId, setBusyDisputeId] = useState<string | null>(null);

  const [cancelReasonByTx, setCancelReasonByTx] = useState<Record<string, string>>({});
  const [disputeReasonByTx, setDisputeReasonByTx] = useState<Record<string, string>>({});
  const [disputeNotesById, setDisputeNotesById] = useState<Record<string, string>>({});

  const refresh = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!userId) return;
    try {
      if (mode === 'initial') setIsInitialLoading(true);
      else setIsRefreshing(true);
      setError(null);
      setSuccess(null);

      const [rawTransactions, rawTransfers, rawDisputes] = await Promise.all([
        tradingApi.getMyTransactionsModel(userId).catch(() => []),
        tradingApi.getMyTransfersModel(userId).catch(() => []),
        tradingApi.getMyDisputesModel(userId).catch(() => []),
      ]);

      setTransactions(rawTransactions);
      setTransfers(rawTransfers);
      setDisputes(rawDisputes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando transacciones');
      if (mode === 'initial') {
        setTransactions([]);
        setTransfers([]);
        setDisputes([]);
      }
    } finally {
      if (mode === 'initial') setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!actorLoading) {
      void refresh('initial');
    }
  }, [actorLoading, refresh]);

  const handleConfirmTransaction = useCallback(async (transactionId: string) => {
    if (!userId) return;
    setBusyTransactionId(transactionId);
    try {
      await tradingApi.confirmTransaction(transactionId, userId);
      setSuccess('Confirmación de transacción registrada correctamente.');
      await refresh('refresh');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo confirmar transacción');
    } finally {
      setBusyTransactionId(null);
    }
  }, [userId, refresh]);

  const handleCancelTransaction = useCallback(async (transactionId: string) => {
    if (!userId) return;
    const reason = (cancelReasonByTx[transactionId] || '').trim();
    if (!reason) {
      setError('Debes indicar un motivo de cancelación.');
      return;
    }

    setBusyTransactionId(transactionId);
    try {
      await tradingApi.cancelTransaction(transactionId, userId, reason);
      setSuccess('Transacción cancelada con rollback seguro.');
      await refresh('refresh');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar la transacción');
    } finally {
      setBusyTransactionId(null);
    }
  }, [userId, cancelReasonByTx, refresh]);

  const handleOpenDispute = useCallback(async (transactionId: string) => {
    if (!userId) return;
    const reason = (disputeReasonByTx[transactionId] || '').trim();
    if (!reason) {
      setError('Debes indicar el motivo de disputa.');
      return;
    }

    setBusyTransactionId(transactionId);
    try {
      await tradingApi.openDispute(transactionId, userId, reason);
      setSuccess('Disputa abierta. La transacción quedó bloqueada mientras se resuelve.');
      await refresh('refresh');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir la disputa');
    } finally {
      setBusyTransactionId(null);
    }
  }, [userId, disputeReasonByTx, refresh]);

  const handleResolveDispute = useCallback(
    async (disputeId: string, action: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT') => {
      if (!userId) return;
      const notes = disputeNotesById[disputeId];
      setBusyDisputeId(disputeId);
      try {
        await tradingApi.resolveDispute(disputeId, userId, action, notes);
        setSuccess('Disputa resuelta correctamente.');
        await refresh('refresh');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo resolver la disputa');
      } finally {
        setBusyDisputeId(null);
      }
    },
    [userId, disputeNotesById, refresh],
  );

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Transacciones"
        subtitle="Gestión completa de transacciones, transferencias y disputas."
        showChecklist={false}
      />

      {error && (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {success && (
        <div className="mx-4 md:mx-6 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {isInitialLoading ? (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      ) : (
        <div className="px-4 md:px-6">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              <TabsTrigger value="transactions">Transacciones</TabsTrigger>
              <TabsTrigger value="transfers">Transferencias</TabsTrigger>
              <TabsTrigger value="disputes">Disputas</TabsTrigger>
            </TabsList>

            <TabsContent value="transactions">
              {transactions.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
                  Aún no tienes transacciones.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {transactions.map((transaction) => {
                    const canManage = transaction.status === 'PENDING_CONFIRMATION';
                    const isInitiator = userId === transaction.initiatorUserId;
                    const alreadyConfirmed = isInitiator
                      ? Boolean(transaction.initiatorConfirmedAt)
                      : Boolean(transaction.counterpartyConfirmedAt);
                    const canConfirm = canManage && !alreadyConfirmed;
                    return (
                      <Card key={transaction.id} className="bg-background/10 border border-border/25 shadow-none">
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm font-medium text-foreground/90">
                              {transaction.type} · {transaction.status}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {new Date(transaction.createdAt).toLocaleString()}
                            </div>
                          </div>

                          <div className="text-xs text-muted-foreground">
                            Iniciador: {transaction.initiatorUserId} · Contraparte: {transaction.counterpartyUserId}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            Transfers: {transaction.transfers?.length || 0} · Auto-aceptada: {transaction.autoAccepted ? 'Sí' : 'No'}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            Confirmación iniciador: {transaction.initiatorConfirmedAt ? 'Sí' : 'No'} · Confirmación contraparte: {transaction.counterpartyConfirmedAt ? 'Sí' : 'No'}
                          </div>

                          {canConfirm ? (
                            <Button
                              size="sm"
                              className="btn-cta"
                              onClick={() => void handleConfirmTransaction(transaction.id)}
                              disabled={busyTransactionId === transaction.id}
                            >
                              <CheckCircle2 className="h-4 w-4 mr-2" />
                              Confirmar transacción
                            </Button>
                          ) : null}

                          {canManage ? (
                            <div className="grid gap-2 md:grid-cols-2">
                              <div className="space-y-2">
                                <Input
                                  placeholder="Motivo de cancelación"
                                  value={cancelReasonByTx[transaction.id] || ''}
                                  onChange={(e) => setCancelReasonByTx((prev) => ({ ...prev, [transaction.id]: e.target.value }))}
                                />
                                <Button
                                  variant="outline"
                                  className="w-full border-destructive/40 text-destructive hover:bg-destructive/10"
                                  onClick={() => void handleCancelTransaction(transaction.id)}
                                  disabled={busyTransactionId === transaction.id}
                                >
                                  <XCircle className="h-4 w-4 mr-2" />
                                  Cancelar transacción
                                </Button>
                              </div>

                              <div className="space-y-2">
                                <Input
                                  placeholder="Motivo de disputa"
                                  value={disputeReasonByTx[transaction.id] || ''}
                                  onChange={(e) => setDisputeReasonByTx((prev) => ({ ...prev, [transaction.id]: e.target.value }))}
                                />
                                <Button
                                  variant="outline"
                                  className="w-full border-amber-400/40 text-amber-300 hover:bg-amber-500/10"
                                  onClick={() => void handleOpenDispute(transaction.id)}
                                  disabled={busyTransactionId === transaction.id}
                                >
                                  <ShieldAlert className="h-4 w-4 mr-2" />
                                  Abrir disputa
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

            <TabsContent value="transfers">
              {transfers.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
                  Aún no tienes transferencias.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {transfers.map((transfer) => {
                    return (
                      <Card key={transfer.id} className="bg-background/10 border border-border/25 shadow-none">
                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm font-medium text-foreground/90">
                              {transfer.assetType} · {transfer.status}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {new Date(transfer.createdAt).toLocaleString()}
                            </div>
                          </div>

                          <div className="text-xs text-muted-foreground">
                            De: {transfer.fromUserId} → Para: {transfer.toUserId}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            Tx: {transfer.transactionId} · Estado original: {transfer.previousStatus}
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="disputes">
              {disputes.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
                  Aún no hay disputas.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {disputes.map((dispute) => {
                    const isOpen = dispute.status === 'OPEN';
                    return (
                      <Card key={dispute.id} className="bg-background/10 border border-border/25 shadow-none">
                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm font-medium text-foreground/90 inline-flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4 text-amber-300" />
                              Disputa {dispute.status}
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
                                value={disputeNotesById[dispute.id] || ''}
                                onChange={(e) =>
                                  setDisputeNotesById((prev) => ({
                                    ...prev,
                                    [dispute.id]: e.target.value,
                                  }))
                                }
                              />
                              <div className="grid gap-2 md:grid-cols-3">
                                <Button
                                  variant="outline"
                                  onClick={() => void handleResolveDispute(dispute.id, 'RESUME')}
                                  disabled={busyDisputeId === dispute.id}
                                >
                                  Reanudar
                                </Button>
                                <Button
                                  variant="outline"
                                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                                  onClick={() => void handleResolveDispute(dispute.id, 'CANCEL_TRANSACTION')}
                                  disabled={busyDisputeId === dispute.id}
                                >
                                  Cancelar transacción
                                </Button>
                                <Button
                                  variant="outline"
                                  className="border-amber-400/40 text-amber-300 hover:bg-amber-500/10"
                                  onClick={() => void handleResolveDispute(dispute.id, 'REJECT')}
                                  disabled={busyDisputeId === dispute.id}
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
          </Tabs>
        </div>
      )}
    </section>
  );
}
