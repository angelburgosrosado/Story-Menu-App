/**
 * For index.css, which every page loads: Tailwind's reset, and the few utility classes that the public pages and the
 * Studio use. A new page outside studio/ must be added here for Tailwind classes to work in it.
 */
export default {
  content: ['./index.html', './studio/*.{ts,tsx}', './index.tsx', './MainLayout.tsx', './SiteShell.tsx', './Home.tsx', './PricingPage.tsx', './LegalPages.tsx',
    './AuthPage.tsx', './LoginPage.tsx', './SignupPage.tsx', './ConfirmEmail.tsx', './PasswordResetPages.tsx'],
};
