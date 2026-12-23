import { ORDER_STATUS_LABELS, isOrderStatus, type CustomerOrderSummary } from '@bindex/shared';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { orderEvents, type OrderItemRow, type OrderRow } from '../db/schema';

export async function customerSummary(db: Db, order: OrderRow, items: OrderItemRow[]): Promise<CustomerOrderSummary> {
  const events = await db
    .select({ to: orderEvents.toStatus, at: orderEvents.createdAt })
    .from(orderEvents)
    .where(eq(orderEvents.orderId, order.id))
    .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id));
  const status = isOrderStatus(order.status) ? order.status : 'pending_payment';
  return {
    publicNo: order.publicNo,
    status,
    statusLabel: ORDER_STATUS_LABELS[status],
    createdAt: order.createdAt,
    items: items.map((i) => ({
      name: i.productName,
      variantName: i.variantName,
      customName: i.customName,
      qty: i.qty,
      unitPriceKurus: i.unitPriceKurus,
      lineTotalKurus: i.lineTotalKurus,
      preorderEtaText: i.stockMode === 'preorder' ? i.preorderEtaText : null,
    })),
    subtotalKurus: order.subtotalKurus,
    shippingKurus: order.shippingKurus,
    vatKurus: order.vatKurus,
    totalKurus: order.totalKurus,
    delivery: { city: order.shipCity, district: order.shipDistrict },
    shipment:
      order.carrierName && order.trackingNumber
        ? { carrierName: order.carrierName, trackingNumber: order.trackingNumber, trackingUrl: order.trackingUrl }
        : null,
    timeline: events.flatMap((e) => (e.to && isOrderStatus(e.to) ? [{ status: e.to, label: ORDER_STATUS_LABELS[e.to], at: e.at }] : [])),
  };
}
