import React from 'react';
import { Helmet } from 'react-helmet-async';

interface LegalPageProps {
    title: string;
    lastUpdated: string;
    children: React.ReactNode;
}

const LegalPageLayout = ({ title, lastUpdated, children }: LegalPageProps) => {
    return (
        <main className="legal">
            <Helmet>
                <title>{`${title} | Story.Menu`}</title>
            </Helmet>
            <h1 className="display small">{title}</h1>
            <p className="quiet">Last updated: {lastUpdated}</p>
            {children}
        </main>
    );
};

export const PrivacyPolicy = () => {
    return (
        <LegalPageLayout title="Privacy Policy" lastUpdated="June 17, 2026">
            <p>At Story.Menu, your privacy is a top priority. This Privacy Policy explains how we collect, use, and protect your personal information.</p>
            <h2>1. Information We Collect</h2>
            <p>We may collect information you provide directly to us (e.g., account details, prompt inputs) and data collected automatically (e.g., cookies, usage analytics).</p>
            <h2>2. How We Use Your Information</h2>
            <p>Your data is used to provide, improve, and personalize our services, including AI generation features, and to ensure security and compliance.</p>
            <h2>3. Data Sharing and Disclosure</h2>
            <p>We do not sell your personal data. We may share data with trusted third-party service providers (such as AI model hosts) strictly for operational purposes.</p>
            <h2>4. Your Rights</h2>
            <p>You have the right to access, update, or delete your personal data. Please contact us to exercise these rights.</p>
            <p><em>Note: This is a placeholder policy. A fully compliant Privacy Policy tailored to GDPR, CCPA, and other relevant jurisdictions must be drafted by legal counsel.</em></p>
        </LegalPageLayout>
    );
};

export const TermsOfService = () => {
    return (
        <LegalPageLayout title="Terms of Service" lastUpdated="June 17, 2026">
            <p>Welcome to Story.Menu. By using our application, you agree to these Terms of Service.</p>
            <h2>1. Acceptance of Terms</h2>
            <p>By accessing and using our service, you agree to be bound by these Terms. If you disagree with any part of the terms, you may not access the service.</p>
            <h2>2. User Content and AI Generation</h2>
            <p>You retain ownership of the prompts you submit. However, AI-generated outputs are subject to specific licensing conditions depending on your tier.</p>
            <h2>3. Acceptable Use</h2>
            <p>You agree not to use the service for any unlawful purposes, or to generate harmful, abusive, or explicitly illegal content.</p>
            <h2>4. Token Sales and Refunds</h2>
            <p>Tokens purchased are non-refundable unless required by law. Token prices are subject to change.</p>
            <p><em>Note: This is a placeholder. Official Terms of Service should be reviewed by legal counsel.</em></p>
        </LegalPageLayout>
    );
};

export const CookiePolicy = () => {
    return (
        <LegalPageLayout title="Cookie Policy" lastUpdated="June 17, 2026">
            <p>This Cookie Policy explains how and why we use cookies and similar technologies on Story.Menu.</p>
            <h2>What Are Cookies?</h2>
            <p>Cookies are small text files placed on your device to help the site provide a better user experience.</p>
            <h2>How We Use Cookies</h2>
            <p>We use essential cookies to maintain your session and preferences (e.g., dark/light mode, language). We may also use analytics cookies to understand how our site is used.</p>
            <h2>Managing Cookies</h2>
            <p>You can control and/or delete cookies as you wish through your browser settings. Disabling essential cookies may affect the functionality of the site.</p>
        </LegalPageLayout>
    );
};

export const DMCA = () => {
    return (
        <LegalPageLayout title="Copyright / DMCA Policy" lastUpdated="June 17, 2026">
            <p>We respect the intellectual property rights of others and expect our users to do the same.</p>
            <h2>Reporting Copyright Infringement</h2>
            <p>If you believe that your work has been copied in a way that constitutes copyright infringement, please provide our Copyright Agent with the necessary information as required by the Digital Millennium Copyright Act (DMCA).</p>
            <h2>Counter-Notice</h2>
            <p>If you believe your content was removed by mistake or misidentification, you may file a counter-notice.</p>
            <p><em>Contact: legal@story.menu</em></p>
        </LegalPageLayout>
    );
};

export const LegalPages = {
    PrivacyPolicy,
    TermsOfService,
    CookiePolicy,
    DMCA
};
