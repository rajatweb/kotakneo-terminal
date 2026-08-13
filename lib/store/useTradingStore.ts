"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { NormalizedOrder, NormalizedPosition, NormalizedTrade, NormalizedMargin, NormalizedFunds } from "@/lib/kotakNeo/normalize";

export type TradingMode = "REAL" | "PAPER";

export interface PaperOrder extends NormalizedOrder {
  token: string;
}

export interface PaperPosition extends NormalizedPosition {
  buyQty: number;
  sellQty: number;
  buyValue: number;
  sellValue: number;
}

interface PlacePaperOrderParams {
  exchangeSegment: string;
  product: string;
  price: string;
  orderType: string; // "MKT" | "L" | "SL" | "SL-M"
  quantity: string;
  validity: string;
  tradingSymbol: string;
  transactionType: "B" | "S";
  triggerPrice?: string;
  token?: string;
  currentLtp?: number;
}

interface TradingStoreState {
  tradingMode: TradingMode;
  paperBalance: number; // Current available cash balance
  initialPaperBalance: number; // Selected starting capital
  realizedPnL: number; // Cumulative realized profit/loss from closed positions
  realBalance: number; // Latest real account available margin from Kotak API
  hasCustomPaperBalance: boolean; // Whether user explicitly picked custom capital
  paperOrders: PaperOrder[];
  paperTrades: NormalizedTrade[];
  paperPositions: PaperPosition[];

  // Actions
  setTradingMode: (mode: TradingMode) => void;
  toggleTradingMode: () => void;
  setPaperBalance: (amount: number) => void;
  setRealBalance: (amount: number) => void;
  syncPaperWithReal: () => void;
  placePaperOrder: (params: PlacePaperOrderParams) => { nOrdNo: string; stat: string };
  cancelPaperOrder: (orderId: string) => { nOrdNo: string; stat: string };
  evaluatePendingPaperOrders: (quotesMap: Record<string, number>) => void;
  resetPaperAccount: (customAmount?: number) => void;
  getPaperMargin: (
    price: number,
    qty: number,
    currentLtp?: number,
    isBuy?: boolean,
    exchangeSegment?: string,
    lotSize?: number,
    product?: string,
    token?: string,
    tradingSymbol?: string
  ) => NormalizedMargin;
  getPaperFunds: () => NormalizedFunds;
}

const DEFAULT_INITIAL_BALANCE = 1000000; // 10 Lakhs fallback

export const useTradingStore = create<TradingStoreState>()(
  persist(
    (set, get) => ({
      tradingMode: "REAL",
      paperBalance: DEFAULT_INITIAL_BALANCE,
      initialPaperBalance: DEFAULT_INITIAL_BALANCE,
      realizedPnL: 0,
      realBalance: 0,
      hasCustomPaperBalance: false,
      paperOrders: [],
      paperTrades: [],
      paperPositions: [],

      setTradingMode: (mode) => set({ tradingMode: mode }),

      toggleTradingMode: () =>
        set((state) => ({
          tradingMode: state.tradingMode === "REAL" ? "PAPER" : "REAL",
        })),

      setRealBalance: (amount) => {
        const { hasCustomPaperBalance } = get();
        set({ realBalance: amount });
        if (!hasCustomPaperBalance && amount > 0) {
          set({
            paperBalance: amount,
            initialPaperBalance: amount,
          });
        }
      },

      syncPaperWithReal: () => {
        const { realBalance } = get();
        const targetAmount = realBalance > 0 ? realBalance : DEFAULT_INITIAL_BALANCE;
        set({
          initialPaperBalance: targetAmount,
          paperBalance: targetAmount,
          realizedPnL: 0,
          hasCustomPaperBalance: false,
          paperOrders: [],
          paperTrades: [],
          paperPositions: [],
        });
      },

      setPaperBalance: (amount) =>
        set({
          initialPaperBalance: amount,
          paperBalance: amount,
          realizedPnL: 0,
          hasCustomPaperBalance: true,
          paperOrders: [],
          paperTrades: [],
          paperPositions: [],
        }),

      placePaperOrder: (params) => {
        const {
          exchangeSegment,
          product,
          price,
          orderType,
          quantity,
          tradingSymbol,
          transactionType,
          triggerPrice,
          token = tradingSymbol,
          currentLtp,
        } = params;

        const qty = Math.max(1, Number(quantity) || 1);
        const inputPrice = Number(price) || 0;
        const livePrc = currentLtp || inputPrice || 100;
        const trigPrice = Number(triggerPrice) || 0;

        // Determine if order executes immediately based on order type & price
        let isImmediate = false;
        let execPrice = inputPrice;

        if (orderType === "MKT") {
          isImmediate = true;
          execPrice = livePrc;
        } else if (orderType === "L") {
          if (transactionType === "B" && inputPrice >= livePrc) {
            isImmediate = true;
            execPrice = livePrc; // Price improvement
          } else if (transactionType === "S" && inputPrice <= livePrc) {
            isImmediate = true;
            execPrice = livePrc; // Price improvement
          } else {
            isImmediate = false;
          }
        } else {
          // SL or SL-M stays pending until trigger
          isImmediate = false;
        }

        // Check if order is exiting an existing position
        const { paperPositions } = get();
        const existingPos = paperPositions.find(
          (p) =>
            p.exchangeSegment === exchangeSegment &&
            (p.token === token || p.tradingSymbol === tradingSymbol) &&
            p.product === product
        );

        let isPureExit = false;
        let effectiveMarginQty = qty;

        if (existingPos) {
          const netQty = existingPos.netQty;
          if (netQty > 0 && transactionType === "S") {
            effectiveMarginQty = Math.max(0, qty - netQty);
            if (qty <= netQty) isPureExit = true;
          } else if (netQty < 0 && transactionType === "B") {
            const shortQty = Math.abs(netQty);
            effectiveMarginQty = Math.max(0, qty - shortQty);
            if (qty <= shortQty) isPureExit = true;
          }
        }

        const requiredMargin = (isImmediate ? execPrice : inputPrice) * effectiveMarginQty;
        const funds = get().getPaperFunds();

        if (!isPureExit && effectiveMarginQty > 0 && funds.availableMargin < requiredMargin) {
          throw new Error(
            `Insufficient paper funds. Required: ₹${requiredMargin.toLocaleString('en-IN')}, Available: ₹${funds.availableMargin.toLocaleString('en-IN')}`
          );
        }

        const now = new Date();
        const timeStr = now.toLocaleTimeString("en-IN", { hour12: false });
        const orderId = `PO${Math.floor(10000000 + Math.random() * 90000000)}`;

        const status = isImmediate ? "COMPLETE" : orderType.startsWith("SL") ? "TRIGGER PENDING" : "OPEN";
        const filledQty = isImmediate ? qty : 0;

        const newOrder: PaperOrder = {
          id: orderId,
          time: timeStr,
          tradingSymbol,
          exchangeSegment,
          side: transactionType === "B" ? "BUY" : "SELL",
          product,
          kind: orderType === "MKT" ? "MARKET" : orderType === "L" ? "LIMIT" : orderType,
          qty,
          filledQty,
          price: inputPrice,
          avgPrice: isImmediate ? execPrice : 0,
          triggerPrice: trigPrice > 0 ? trigPrice : undefined,
          status,
          isAMO: false,
          token,
        };

        let updatedTrades = get().paperTrades;
        let updatedPositions = get().paperPositions;
        let updatedBalance = get().paperBalance;
        let updatedRealizedPnL = get().realizedPnL;

        if (isImmediate) {
          const newTrade: NormalizedTrade = {
            id: orderId,
            time: timeStr,
            tradingSymbol,
            exchangeSegment,
            side: newOrder.side,
            product,
            kind: newOrder.kind,
            qty,
            filledQty: qty,
            avgPrice: execPrice,
          };
          updatedTrades = [newTrade, ...get().paperTrades];

          const existingPosIndex = updatedPositions.findIndex(
            (p) => p.exchangeSegment === exchangeSegment && (p.token === token || p.tradingSymbol === tradingSymbol) && p.product === product
          );

          if (existingPosIndex >= 0) {
            const pos = { ...updatedPositions[existingPosIndex] };

            if (transactionType === "B") {
              pos.netQty += qty;
              pos.buyQty += qty;
              pos.buyValue += execPrice * qty;
            } else {
              pos.netQty -= qty;
              pos.sellQty += qty;
              pos.sellValue += execPrice * qty;
            }

            if (pos.netQty === 0) {
              const pnl = pos.sellValue - pos.buyValue;
              updatedRealizedPnL += pnl;
              updatedBalance += pnl;
              updatedPositions = updatedPositions.filter((_, idx) => idx !== existingPosIndex);
            } else {
              const buyAvg = pos.buyQty > 0 ? pos.buyValue / pos.buyQty : 0;
              const sellAvg = pos.sellQty > 0 ? pos.sellValue / pos.sellQty : 0;
              pos.avgPrice = pos.netQty > 0 ? buyAvg : pos.netQty < 0 ? sellAvg : 0;
              updatedPositions = [...updatedPositions];
              updatedPositions[existingPosIndex] = pos;
            }
          } else {
            const newPos: PaperPosition = {
              symbol: tradingSymbol,
              tradingSymbol,
              exchangeSegment,
              token,
              product,
              netQty: transactionType === "B" ? qty : -qty,
              avgPrice: execPrice,
              ltp: currentLtp ?? execPrice,
              pnl: 0,
              buyQty: transactionType === "B" ? qty : 0,
              sellQty: transactionType === "S" ? qty : 0,
              buyValue: transactionType === "B" ? execPrice * qty : 0,
              sellValue: transactionType === "S" ? execPrice * qty : 0,
            };
            updatedPositions = [newPos, ...updatedPositions];
          }
        }

        set({
          paperOrders: [newOrder, ...get().paperOrders],
          paperTrades: updatedTrades,
          paperPositions: updatedPositions,
          paperBalance: updatedBalance,
          realizedPnL: updatedRealizedPnL,
        });

        return { nOrdNo: orderId, stat: "Ok" };
      },

      cancelPaperOrder: (orderId) => {
        const orders = get().paperOrders;
        const updated = orders.map((o) =>
          o.id === orderId ? { ...o, status: "CANCELLED" as const } : o
        );
        set({ paperOrders: updated });
        return { nOrdNo: orderId, stat: "Ok" };
      },

      evaluatePendingPaperOrders: (quotesMap) => {
        const { paperOrders, paperPositions, paperTrades, paperBalance, realizedPnL } = get();

        const pendingOrders = paperOrders.filter(
          (o) => o.status === "OPEN" || o.status === "TRIGGER PENDING"
        );
        if (pendingOrders.length === 0) return;

        let ordersChanged = false;
        let updatedOrders = [...paperOrders];
        let updatedPositions = [...paperPositions];
        let updatedTrades = [...paperTrades];
        let updatedBalance = paperBalance;
        let updatedRealizedPnL = realizedPnL;

        const now = new Date();
        const timeStr = now.toLocaleTimeString("en-IN", { hour12: false });

        for (let i = 0; i < updatedOrders.length; i++) {
          const order = updatedOrders[i];
          if (order.status !== "OPEN" && order.status !== "TRIGGER PENDING") continue;

          const livePrice = quotesMap[order.token];
          if (livePrice === undefined || livePrice <= 0) continue;

          let shouldFill = false;
          let fillPrice = livePrice;

          if (order.kind === "LIMIT") {
            if (order.side === "BUY" && livePrice <= order.price) {
              shouldFill = true;
              fillPrice = order.price;
            } else if (order.side === "SELL" && livePrice >= order.price) {
              shouldFill = true;
              fillPrice = order.price;
            }
          } else if (order.kind === "SL" || order.kind === "SL-M") {
            const trig = order.triggerPrice || 0;
            if (order.side === "BUY" && livePrice >= trig) {
              shouldFill = true;
              fillPrice = order.kind === "SL" && order.price > 0 ? order.price : livePrice;
            } else if (order.side === "SELL" && livePrice <= trig) {
              shouldFill = true;
              fillPrice = order.kind === "SL" && order.price > 0 ? order.price : livePrice;
            }
          }

          if (shouldFill) {
            ordersChanged = true;
            updatedOrders[i] = {
              ...order,
              status: "COMPLETE",
              filledQty: order.qty,
              avgPrice: fillPrice,
            };

            const newTrade: NormalizedTrade = {
              id: order.id,
              time: timeStr,
              tradingSymbol: order.tradingSymbol,
              exchangeSegment: order.exchangeSegment,
              side: order.side,
              product: order.product,
              kind: order.kind,
              qty: order.qty,
              filledQty: order.qty,
              avgPrice: fillPrice,
            };
            updatedTrades = [newTrade, ...updatedTrades];

            // Update Position
            const posIdx = updatedPositions.findIndex(
              (p) =>
                p.exchangeSegment === order.exchangeSegment &&
                p.token === order.token &&
                p.product === order.product
            );

            const isBuy = order.side === "BUY";
            const qty = order.qty;

            if (posIdx >= 0) {
              const pos = { ...updatedPositions[posIdx] };

              if (isBuy) {
                pos.netQty += qty;
                pos.buyQty += qty;
                pos.buyValue += fillPrice * qty;
              } else {
                pos.netQty -= qty;
                pos.sellQty += qty;
                pos.sellValue += fillPrice * qty;
              }

              if (pos.netQty === 0) {
                const pnl = pos.sellValue - pos.buyValue;
                updatedRealizedPnL += pnl;
                updatedBalance += pnl;
                updatedPositions = updatedPositions.filter((_, idx) => idx !== posIdx);
              } else {
                const buyAvg = pos.buyQty > 0 ? pos.buyValue / pos.buyQty : 0;
                const sellAvg = pos.sellQty > 0 ? pos.sellValue / pos.sellQty : 0;
                pos.avgPrice = pos.netQty > 0 ? buyAvg : pos.netQty < 0 ? sellAvg : 0;
                updatedPositions[posIdx] = pos;
              }
            } else {
              const newPos: PaperPosition = {
                symbol: order.tradingSymbol,
                tradingSymbol: order.tradingSymbol,
                exchangeSegment: order.exchangeSegment,
                token: order.token,
                product: order.product,
                netQty: isBuy ? qty : -qty,
                avgPrice: fillPrice,
                ltp: livePrice,
                pnl: 0,
                buyQty: isBuy ? qty : 0,
                sellQty: isBuy ? 0 : qty,
                buyValue: isBuy ? fillPrice * qty : 0,
                sellValue: isBuy ? 0 : fillPrice * qty,
              };
              updatedPositions = [newPos, ...updatedPositions];
            }
          }
        }

        if (ordersChanged) {
          set({
            paperOrders: updatedOrders,
            paperTrades: updatedTrades,
            paperPositions: updatedPositions,
            paperBalance: updatedBalance,
            realizedPnL: updatedRealizedPnL,
          });
        }
      },

      resetPaperAccount: (customAmount) => {
        const amount = customAmount ?? get().initialPaperBalance ?? DEFAULT_INITIAL_BALANCE;
        set({
          paperBalance: amount,
          initialPaperBalance: amount,
          realizedPnL: 0,
          paperOrders: [],
          paperTrades: [],
          paperPositions: [],
        });
      },

      getPaperMargin: (
        price,
        qty,
        currentLtp,
        isBuy = true,
        exchangeSegment = "",
        lotSize = 1,
        product = "",
        token = "",
        tradingSymbol = ""
      ) => {
        const { paperPositions } = get();

        const existingPos = paperPositions.find(
          (p) =>
            p.exchangeSegment === exchangeSegment &&
            (p.token === token || p.tradingSymbol === tradingSymbol) &&
            p.product === product
        );

        let isPureExit = false;
        let effectiveMarginQty = qty;

        if (existingPos) {
          const netQty = existingPos.netQty;
          if (netQty > 0 && !isBuy) {
            effectiveMarginQty = Math.max(0, qty - netQty);
            if (qty <= netQty) isPureExit = true;
          } else if (netQty < 0 && isBuy) {
            const shortQty = Math.abs(netQty);
            effectiveMarginQty = Math.max(0, qty - shortQty);
            if (qty <= shortQty) isPureExit = true;
          }
        }

        const execPrc = price > 0 ? price : (currentLtp || 100);
        const optionPremium = execPrc * effectiveMarginQty;
        const isFo = exchangeSegment.toLowerCase().includes("fo");
        const isOptionSell = isFo && !isBuy;

        let reqMargin = optionPremium;
        if (isOptionSell && effectiveMarginQty > 0) {
          const lots = Math.ceil(effectiveMarginQty / (lotSize > 0 ? lotSize : 1));
          reqMargin = Math.max(optionPremium * 4, optionPremium + 75000 * lots);
        } else if (!isBuy && effectiveMarginQty > 0) {
          reqMargin = optionPremium * 0.20;
        }

        if (isPureExit) {
          reqMargin = 0;
        }

        const funds = get().getPaperFunds();
        const available = funds.availableMargin;

        return {
          orderMargin: reqMargin,
          requiredMargin: reqMargin,
          marginUsed: funds.marginUsed,
          totalMarginUsed: funds.marginUsed + reqMargin,
          availableMargin: available,
          afterOrderMargin: available - reqMargin,
          availableCash: available,
          insufficientFunds: isPureExit ? 0 : Math.max(0, reqMargin - available),
          isValid: isPureExit ? true : available >= reqMargin,
        };
      },

      getPaperFunds: () => {
        const { paperBalance, paperPositions } = get();
        const marginUsed = paperPositions.reduce((acc, p) => acc + Math.abs(p.netQty * p.avgPrice), 0);
        const availableMargin = Math.max(0, paperBalance);

        return {
          availableMargin,
          marginUsed,
          collateral: 0,
          payIn: 0,
          payOut: 0,
        };
      },
    }),
    {
      name: "kotak-neo-paper-trading-store",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
