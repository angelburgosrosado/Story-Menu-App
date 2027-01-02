import React from 'react';
import { 
    Shield, Activity, Users, DollarSign, Layers, Globe, 
    AlertTriangle, CreditCard, Layout, Cpu, TrendingUp, Key, Terminal, X, Play, LayoutDashboard, Newspaper 
} from 'lucide-react';

import { accountLink } from './parts';

interface AdminSidebarNavProps {
    activeTab: string;
    setActiveTab: (tab: any) => void;
    flagsCount: number;
    authEmail: string;
    /** False for someone here with only an admin password */
    hasAccount: boolean;
    onSignOut: () => void;
}

export const AdminSidebarNav: React.FC<AdminSidebarNavProps> = ({
    activeTab,
    setActiveTab,
    flagsCount,
    authEmail,
    hasAccount,
    onSignOut
}) => {
    const NavItem = ({
        tab,
        icon: Icon,
        label,
        alertCount = 0,
    }: {
        tab: string;
        icon: any;
        label: string;
        alertCount?: number;
    }) => (
        <button
            onClick={() => setActiveTab(tab)}
            className={`w-full flex items-center gap-3 px-6 py-3.5 text-sm font-medium transition-all duration-200 border-l-4 ${
                activeTab === tab 
                    ? "border-blue-500 bg-slate-800/50 text-white" 
                    : "border-transparent text-slate-400 hover:bg-slate-800/30 hover:text-slate-200"
            }`}
        >
            <Icon
                size={18}
                className={activeTab === tab ? "text-blue-500" : "text-slate-500"}
            />
            {label}
            {alertCount > 0 && (
                <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                    {alertCount}
                </span>
            )}
        </button>
    );

    return (
        <div className="w-full h-72 shrink-0 md:w-64 md:h-screen md:sticky md:top-0 bg-slate-950 flex flex-col shadow-2xl z-20 transition-all border-r border-slate-800/50">
            <div className="px-6 py-3 md:p-6 border-b border-slate-800/50">
                <h2 className="text-xl font-black text-white flex items-center gap-3 tracking-tight">
                    <div className="p-2 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg shadow-lg shadow-blue-900/20">
                        <Shield size={20} className="text-white" />
                    </div>
                    Command Center
                </h2>
            </div>

            <div className="flex-1 overflow-y-auto py-6 space-y-1">
                <div className="px-6 mb-2 text-xs font-bold text-slate-400">Your site</div>
                <NavItem tab="overview" icon={LayoutDashboard} label="Overview" />
                <NavItem tab="memberships" icon={Users} label="Accounts" />
                <NavItem tab="usage" icon={TrendingUp} label="Token use" />
                <NavItem tab="dashboard" icon={Activity} label="Visitors & problems" />
                <NavItem tab="administrators" icon={Key} label="Admins" />

                <div className="px-6 pt-6 mb-2 text-xs font-bold text-slate-400">Content</div>
                <NavItem tab="moderation" icon={AlertTriangle} label="Moderation Queue" alertCount={flagsCount} />
                <NavItem tab="news" icon={Newspaper} label="News shorts" />
                <NavItem tab="global_characters" icon={Users} label="Global Characters" />
                <NavItem tab="categories" icon={Layers} label="Taxonomy" />
                <NavItem tab="languages" icon={Globe} label="Languages & Glossary" />

                <div className="px-6 pt-6 mb-2 text-xs font-bold text-slate-400">Settings</div>
                <NavItem tab="plans" icon={DollarSign} label="Subscription Plans" />
                <NavItem tab="integrations" icon={CreditCard} label="Payment APIs" />
                <NavItem tab="ai_config" icon={Cpu} label="AI Settings" />
                <NavItem tab="features" icon={Layout} label="GUI Toggles" />

                <div className="px-6 pt-6 mb-2 text-xs font-bold text-slate-400">Checks and testing</div>
                <NavItem tab="logs" icon={Terminal} label="Webhook & Errors" />
                <NavItem tab="diagnostics" icon={Terminal} label="System Diagnostics" />
                <NavItem tab="rate_limits" icon={Activity} label="Rate Limits" />
                <NavItem tab="ai_sandbox" icon={Play} label="Prompt sandbox" />
            </div>

            <div className="p-3 md:p-5 border-t border-slate-800/50 bg-slate-900/50">
                <div className="hidden md:flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
                        <span className="text-slate-300 font-bold text-xs">
                            {authEmail.charAt(0).toUpperCase()}
                        </span>
                    </div>
                    <div className="flex-1 overflow-hidden">
                        <div className="text-xs font-bold text-slate-300 truncate">
                            {authEmail}
                        </div>
                        {hasAccount && <a href={accountLink(authEmail)} className="text-xs text-slate-400 underline hover:text-white">Your account</a>}
                    </div>
                </div>
                <div className="flex gap-2 md:flex-col">
                    <button
                        onClick={() => (window.location.href = "/")}
                        className="w-full bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-400 hover:text-indigo-300 py-2 rounded-lg text-xs font-bold border border-indigo-500/30 transition-all flex items-center justify-center gap-2"
                    >
                        <Globe size={14} /> Open the site
                    </button>
                    <button
                        onClick={() => onSignOut()}
                        className="w-full bg-slate-800 hover:bg-red-500/10 text-slate-300 hover:text-red-400 py-2 rounded-lg text-xs font-bold border border-slate-700 hover:border-red-500/30 transition-all flex items-center justify-center gap-2"
                    >
                        <X size={14} /> Sign out
                    </button>
                </div>
            </div>
        </div>
    );
};
