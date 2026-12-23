/** What everything costs. The checkout page shows these and the server charges them, so the two can never differ. */
export const PLANS = {
    Pro: { price: 8, label: 'Starter Tier', tokens: 1000 },
    Enterprise: { price: 15, label: 'Pro Tier', tokens: 2500 },
};
export const ADDONS = {
    watermark: { price: 4, label: 'Watermark Removal' },
    priorityQueue: { price: 9, label: 'Priority GPU Queue' },
    premiumModels: { price: 14, label: 'Premium LLMs' },
};
export const TOPUPS = {
    Starter: { price: 5, label: 'Starter Pack', tokens: 500 },
    Creator: { price: 10, label: 'Creator Pack', tokens: 1200 },
    Studio: { price: 25, label: 'Studio Pack', tokens: 3500 },
};

export interface Order { type: 'subscription' | 'topup'; item: string; addons?: string[] }
export interface PricedOrder { cents: number; tokens: number; label: string; /** Empty for a token pack, which leaves the plan as it is */ tier: string }

/** Null when the order names something that is not sold. */
export function priceOrder(order: any): PricedOrder | null {
    const pick = (list: any, name: any) => (typeof name === 'string' && Object.hasOwn(list, name) ? list[name] : null);
    if (order?.type === 'topup') {
        const pack = pick(TOPUPS, order.item);
        return pack && { cents: pack.price * 100, tokens: pack.tokens, label: pack.label, tier: '' };
    }
    if (order?.type !== 'subscription') return null;
    const plan = pick(PLANS, order.item);
    const extras = [...new Set(Array.isArray(order.addons) ? order.addons : [])].map(name => pick(ADDONS, name));
    if (!plan || extras.includes(null)) return null;
    const label = plan.label + (extras.length ? ` w/ ${extras.map(extra => extra.label).join(', ')}` : '');
    return { cents: 100 * extras.reduce((sum, extra) => sum + extra.price, plan.price), tokens: plan.tokens, label, tier: label.slice(0, 100) };
}
