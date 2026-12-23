/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { CreditCard, Shield, Lock, CheckCircle2, X, AlertCircle, Sparkles, Send, Globe, Star, ShoppingCart, Zap, ExternalLink, Check } from 'lucide-react';
import { ADDONS, PLANS, TOPUPS } from './checkoutPrices';
import { refreshAccount } from './signIn';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';



interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTier: 'Pro' | 'Enterprise';
  currentUser: { id: string; email: string; displayName?: string; isOffline?: boolean } | null;
  onUpgradeSuccessful: (tier: string, paymentMethod: string, subscriptionId: string) => void;
}

export const CheckoutModalContent: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  initialTier,
  currentUser,
  onUpgradeSuccessful,
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const { t } = useTranslation();
  const [purchaseType, setPurchaseType] = useState<'subscription' | 'topup'>('subscription');
  const [tier, setTier] = useState<'Pro' | 'Enterprise'>(initialTier);
  const [topupTier, setTopupTier] = useState<'Starter' | 'Creator' | 'Studio'>('Starter');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<any | null>(null);
  
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (isOpen) {
      dialogRef.current?.showModal();
    } else {
      dialogRef.current?.close();
    }
  }, [isOpen]);

  // Stripe form fields are handled by Stripe Elements now
  const [zipCode, setZipCode] = useState('');

  const pricing = {
    Pro: {
      ...PLANS.Pro,
      features: [
        '1,000 Credits / month (~100 comics)',
        'Basic Art Styles',
        'Standard Queue',
      ]
    },
    Enterprise: {
      ...PLANS.Enterprise,
      features: [
        '2,500 Credits / month (~250 comics)',
        'Advanced Art Styles',
        'Commercial Rights',
      ]
    },
  };

  const addons: Record<string, { price: number; label: string; desc: string }> = {
    watermark: { ...ADDONS.watermark, desc: 'Remove Story.Menu branding from exports' },
    priorityQueue: { ...ADDONS.priorityQueue, desc: 'Instant generation bypassing standard wait times' },
    premiumModels: { ...ADDONS.premiumModels, desc: 'Unlock GPT-4o, Claude 3.5, and Gemini 1.5 Pro' }
  };

  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);

  const topupPricing = TOPUPS;
  const total = purchaseType === 'subscription'
    ? pricing[tier].price + selectedAddons.reduce((sum, key) => sum + addons[key].price, 0)
    : topupPricing[topupTier].price;

  // (Removed manual card parsing logic)

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError(t('checkout.errEmail'));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (!currentUser || currentUser.isOffline) throw new Error('Sign in first, so the tokens go to your account.');
      if (!stripe || !elements) throw new Error('Card payments are not available right now. Try again later.');
      const cardEl = elements.getElement(CardElement);
      if (!cardEl) throw new Error('Enter your card details.');

      const post = async (path: string, body: object) => {
        const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const answer = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(answer.error || 'Payment failed');
        return answer;
      };

      // 1. The server works out the price from what was picked
      const order = purchaseType === 'subscription'
        ? { type: 'subscription', item: tier, addons: selectedAddons }
        : { type: 'topup', item: topupTier };
      const { clientSecret } = await post('/api/checkout/intent', order);

      // 2. Stripe takes the payment
      const { error: confirmError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: { card: cardEl as any, billing_details: { email, address: { postal_code: zipCode } } }
      });
      if (confirmError) throw new Error(confirmError.message);

      // 3. The server checks the payment with Stripe and adds the tokens or plan
      const data = await post('/api/checkout', { paymentIntentId: paymentIntent.id });

      window.dispatchEvent(new Event('close-checkout-modal'));
      window.dispatchEvent(new Event('refresh-subscription-status'));
      const account = await refreshAccount();
      setSuccess({ ...data, email });
      setTimeout(() => {
        onUpgradeSuccessful(data.tier || account?.tier || 'Free', data.paymentMethod, data.subscriptionId || account?.subscriptionId || '');
      }, 3500);

    } catch (err: any) {
      setError(err.message || 'The payment did not go through. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      role="dialog" aria-modal="true" aria-label="Checkout" className="native-modal w-full max-w-2xl bg-slate-900 border-4 border-black shadow-[12px_12px_0px_#000] text-white flex-col md:flex-row overflow-hidden"
      id="checkout-panel"
    >
      <div className="flex flex-col md:flex-row w-full h-full relative">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-slate-400 hover:text-white hover:bg-slate-800 p-1.5 border border-slate-800 rounded-none z-10 transition-colors"
          id="btn-checkout-close"
        >
          <X size={18} />
        </button>

        {success ? (
          <div className="w-full p-8 text-center flex flex-col items-center justify-center space-y-6 bg-slate-950">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-yellow-400/20 blur-xl animate-pulse"></div>
              <div className="w-16 h-16 rounded-full bg-yellow-400 text-black flex items-center justify-center border-4 border-black relative z-10 animate-bounce">
                <CheckCircle2 size={36} strokeWidth={2.5} />
              </div>
            </div>
            
            <div className="space-y-2">
              <span className="text-[10px] font-mono tracking-widest text-yellow-500 uppercase font-black">{t('checkout.auto1', 'TRANSACTION AUTHORIZED')}</span>
              <h2 className="text-3xl font-black font-sans uppercase tracking-wider text-yellow-400">{t('checkout.auto2', 'MULTIVERSE UNLOCKED!')}</h2>
              <p className="text-xs text-slate-300 font-mono max-w-md mx-auto leading-relaxed">
                The payment for <span className="text-white font-bold">{success.email}</span> went through and your account is up to date.
              </p>
            </div>

            <div className="w-full max-w-sm bg-slate-900 border-2 border-slate-800 p-4 font-mono text-[11px] text-left space-y-2">
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-500">{t('checkout.auto3', 'TRANSACTION ID:')}</span>
                <span className="text-yellow-400 font-bold">{success.subscriptionId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{success.type === 'topup' ? 'PURCHASED PACKAGE:' : t('checkout.auto4', 'UPGRADE TIER:')}</span>
                <span className="text-white font-bold uppercase">{success.label}</span>
              </div>
              {success.tokensAwarded > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">TOKENS AWARDED:</span>
                  <span className="text-yellow-400 font-bold">+{success.tokensAwarded}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">{t('checkout.auto5', 'PAYMENT PROXY:')}</span>
                <span className="text-cyan-400 font-bold">{success.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('checkout.auto6', 'TYPE:')}</span>
                <span className="text-green-400 font-bold">{success.type === 'topup' ? 'One-time Top-Up' : 'Plan'}</span>
              </div>
            </div>

            <p className="text-[10px] text-slate-500 font-mono animate-pulse">
              Re-materializing your creative workspace parameters...
            </p>
          </div>
        ) : (
          <>
            {/* Left side: Package parameters */}
            <div className="w-full md:w-5/12 bg-slate-950 p-6 flex flex-col justify-between border-b md:border-b-0 md:border-r-4 border-black">
              <div className="space-y-6">
                
                {/* Purchase Type Switcher */}
                <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1 border border-slate-800">
                  <button
                    onClick={() => setPurchaseType('subscription')}
                    className={`py-1.5 text-[10px] font-mono uppercase font-bold text-center border transition-all ${
                      purchaseType === 'subscription'
                        ? 'bg-yellow-400 text-black border-yellow-400 font-black'
                        : 'text-slate-400 border-transparent hover:text-white'
                    }`}
                  >
                    Subscriptions
                  </button>
                  <button
                    onClick={() => setPurchaseType('topup')}
                    className={`py-1.5 text-[10px] font-mono uppercase font-bold text-center border transition-all ${
                      purchaseType === 'topup'
                        ? 'bg-yellow-400 text-black border-yellow-400 font-black'
                        : 'text-slate-400 border-transparent hover:text-white'
                    }`}
                  >
                    Token Top-Ups
                  </button>
                </div>

                {purchaseType === 'subscription' ? (
                  <>
                    <div>
                      <span className="inline-flex bg-yellow-950/80 border border-yellow-700 text-yellow-300 px-2 py-0.5 text-[9px] font-mono uppercase font-black rounded-none">
                        STORY.MENU SUBSCRIPTION
                      </span>
                      <div className="flex justify-between items-baseline mt-2">
                        <h3 className="text-xl font-black font-sans uppercase tracking-wide text-white">
                          {pricing[tier]?.label.split('(')[0]}
                        </h3>
                        <span className="text-2xl font-black text-yellow-400 font-mono">
                          ${pricing[tier]?.price}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono mt-1">
                        One payment for one month. It does not renew by itself.
                      </p>
                    </div>

                    {/* Plan switcher */}
                    <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1 border border-slate-800">
                      <button
                        onClick={() => setTier('Pro')}
                        className={`py-1.5 text-[10px] font-mono uppercase font-bold text-center border transition-all ${
                          tier === 'Pro'
                            ? 'bg-yellow-400 text-black border-yellow-400 font-black'
                            : 'text-slate-400 border-transparent hover:text-white'
                        }`}
                      >
                        {pricing.Pro.label} (${pricing.Pro.price})
                      </button>
                      <button
                        onClick={() => setTier('Enterprise')}
                        className={`py-1.5 text-[10px] font-mono uppercase font-bold text-center border transition-all ${
                          tier === 'Enterprise'
                            ? 'bg-yellow-400 text-black border-yellow-400 font-black'
                            : 'text-slate-400 border-transparent hover:text-white'
                        }`}
                      >
                        {pricing.Enterprise.label} (${pricing.Enterprise.price})
                      </button>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-[10px] font-mono font-black text-slate-400 uppercase tracking-widest">{t('checkout.auto8', 'ACTIVATED INITIATIVES:')}</h4>
                      <ul className="space-y-1.5 text-[11px] font-mono text-slate-300">
                        {pricing[tier]?.features.map((feature, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="text-yellow-400 font-bold">✓</span>
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 mt-4">
                      <h4 className="text-[10px] font-mono font-black text-slate-400 uppercase tracking-widest">Available Add-ons:</h4>
                      <div className="space-y-2">
                        {Object.entries(addons).map(([key, addon]) => (
                          <label key={key} className={`flex items-start gap-2 p-2 border cursor-pointer transition-colors ${selectedAddons.includes(key) ? 'border-yellow-400 bg-yellow-400/10' : 'border-slate-800 bg-slate-900/50 hover:border-slate-600'}`}>
                            <input 
                              type="checkbox" 
                              className="mt-1"
                              checked={selectedAddons.includes(key)}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedAddons(prev => [...prev, key]);
                                else setSelectedAddons(prev => prev.filter(a => a !== key));
                              }}
                            />
                            <div className="flex flex-col">
                              <div className="flex justify-between w-full gap-2">
                                <span className="text-[11px] font-bold text-white font-mono">{addon?.label}</span>
                                <span className="text-[11px] font-mono text-yellow-400">+${addon.price}/mo</span>
                              </div>
                              <span className="text-[10px] text-slate-400 font-sans mt-0.5">{addon.desc}</span>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span className="inline-flex bg-cyan-950/80 border border-cyan-700 text-cyan-300 px-2 py-0.5 text-[9px] font-mono uppercase font-black rounded-none">
                        ONE-TIME TOP-UP
                      </span>
                      <div className="flex justify-between items-baseline mt-2">
                        <h3 className="text-xl font-black font-sans uppercase tracking-wide text-white">
                          {topupPricing[topupTier]?.label}
                        </h3>
                        <span className="text-2xl font-black text-cyan-400 font-mono">
                          ${topupPricing[topupTier]?.price}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono mt-1">
                        One-time purchase. Tokens never expire.
                      </p>
                    </div>

                    {/* Topup switcher */}
                    <div className="flex flex-col gap-2 bg-slate-900 p-1 border border-slate-800">
                      {(['Starter', 'Creator', 'Studio'] as const).map((pk) => (
                        <button
                          key={pk}
                          onClick={() => setTopupTier(pk)}
                          className={`py-2 text-[10px] font-mono uppercase font-bold text-center border transition-all flex justify-between px-3 ${
                            topupTier === pk
                              ? 'bg-cyan-400 text-black border-cyan-400 font-black'
                              : 'text-slate-400 border-transparent hover:text-white bg-slate-950/50 hover:bg-slate-800'
                          }`}
                        >
                          <span>{topupPricing[pk]?.label}</span>
                          <span>{topupPricing[pk]?.tokens} Tokens for ${topupPricing[pk]?.price}</span>
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2 mt-4">
                      <h4 className="text-[10px] font-mono font-black text-slate-400 uppercase tracking-widest">WHY TOP-UPS?</h4>
                      <ul className="space-y-1.5 text-[11px] font-mono text-slate-300">
                         <li className="flex items-start gap-1.5">
                            <Zap className="text-cyan-400" size={14} />
                            <span>Only pay for what you generate</span>
                         </li>
                         <li className="flex items-start gap-1.5">
                            <Check className="text-cyan-400" size={14} />
                            <span>Stackable with active subscriptions</span>
                         </li>
                         <li className="flex items-start gap-1.5">
                            <Lock className="text-cyan-400" size={14} />
                            <span>Tokens securely bound to your account</span>
                         </li>
                      </ul>
                    </div>
                  </>
                )}

              </div>

              <div className="pt-6 border-t border-slate-900 mt-6 flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                <Lock size={12} className="text-slate-400" />
                <span>{t('checkout.auto9', 'PCI-Compliant 256-bit Encrypted Tunneling')}</span>
              </div>
            </div>

            {/* Right side: Payment selection & form */}
            <form onSubmit={handleCheckoutSubmit} className="w-full md:w-7/12 p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold font-sans uppercase tracking-wider text-yellow-400">
                    SECURE TRANSACTIONS
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                    Align your provider coordinates below to unlock the multimodal chassis.
                  </p>
                </div>

                {error && (
                  <div className="bg-red-950/80 border border-red-500 text-red-200 text-[11px] font-mono p-3 flex items-center gap-2">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Email coordinates entry */}
                <div className="space-y-1">
                  <label className="block text-[10px] uppercase font-bold tracking-wider text-slate-400 font-mono">
                    Creator Email (for invoice confirmation)
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="creator@multiverse.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-black border border-slate-800 focus:border-yellow-400 py-2 px-3 text-xs outline-none text-white font-mono"
                  />
                </div>

                  <div className="space-y-3 p-3 bg-black/60 border border-slate-900">
                    <div className="space-y-1">
                      <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-500 font-mono">
                        CREDIT OR DEBIT CARD
                      </label>
                      <div className="relative p-3 bg-black border border-slate-800 focus-within:border-yellow-400">
                        <CardElement options={{
                          style: {
                            base: {
                              fontSize: '14px',
                              color: '#ffffff',
                              fontFamily: 'monospace',
                              '::placeholder': {
                                color: '#475569',
                              },
                            },
                            invalid: {
                              color: '#ef4444',
                            },
                          },
                        }} />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-500 font-mono">
                        BILLING ZIP / POSTAL CODE
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="90210"
                        value={zipCode}
                        onChange={(e) => setZipCode(e.target.value.substring(0, 10))}
                        className="w-full bg-black border border-slate-800 focus:border-yellow-400 py-1.5 px-3 text-xs outline-none text-white font-mono placeholder-slate-700"
                      />
                    </div>
                  </div>
              </div>

              <div className="space-y-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-premium w-full bg-yellow-400 hover:bg-yellow-300 text-black border-2 border-black font-sans uppercase text-xs font-black py-3 shadow-[4px_4px_0px_#000] cursor-pointer flex items-center justify-center gap-2 duration-100 disabled:opacity-50"
                  id="btn-checkout-submit"
                >
                  <Sparkles size={14} className={loading ? 'animate-spin' : ''} />
                  <span>{loading ? 'Processing Cryptographic Authorization...' : `PROCEED WITH $${total} ${purchaseType === 'subscription' ? 'SUBSCRIPTION' : 'TOP-UP'}`}</span>
                </button>

                <div className="flex justify-center items-center gap-4 text-[10px] font-mono text-slate-500">
                  <span className="flex items-center gap-1"><Shield size={12} /> {t('checkout.auto13', 'SECURE GATEWAY')}</span>
                  <span className="flex items-center gap-1"><Globe size={12} /> {t('checkout.auto14', 'GLOBAL CURRENCY ACCEPTS')}</span>
                </div>
              </div>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
};

let stripePromise: Promise<any> | null = null;
const initializeStripe = () => {
    if (!stripePromise) {
        stripePromise = fetch('/api/checkout/config')
            .then(res => res.json())
            .then(data => {
                if (data.publishableKey) {
                    return loadStripe(data.publishableKey);
                }
                return null;
            })
            .catch(() => null);
    }
    return stripePromise;
};

export const CheckoutModal: React.FC<CheckoutModalProps> = (props) => {
    return (
        <Elements stripe={initializeStripe()}>
            <CheckoutModalContent {...props} />
        </Elements>
    );
};
