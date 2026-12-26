import React from 'react';
import { Helmet } from 'react-helmet-async';
import { FREE_TOKENS } from './checkoutPrices';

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

// These two pages describe what the app really does. When a service, a price rule or what is stored changes, change them too.
const UPDATED = 'December 26, 2026';
const Mail = () => <a href="mailto:admin@story.menu">admin@story.menu</a>;

export const PrivacyPolicy = () => {
    return (
        <LegalPageLayout title="Privacy Policy" lastUpdated={UPDATED}>
            <p>Story.Menu is run by AB Global Consulting, doing business as Story.Menu (“we”). This policy says what we collect when you use www.story.menu, why, who else receives it, and what you can ask us to do. Questions go to <Mail />.</p>

            <h2>The short version</h2>
            <ul>
                <li>In the Studio, your original photos stay in your browser. The photos you choose to use are sent to AI companies that read and draw them.</li>
                <li>One of those companies, Black Forest Labs, may use what it receives to train its AI.</li>
                <li>When you tell the Studio that someone in your photos is under 18, those photos are not sent to any AI company.</li>
                <li>We do not show ads, and we do not sell your personal information for money.</li>
                <li>You can ask for a copy of your information, or have your account deleted, by writing to us.</li>
            </ul>

            <h2>1. What we collect</h2>
            <p><strong>Your account.</strong> Your name, email address and password. The password is stored only in a scrambled form. If you sign in with Google, Google gives us your name, email address and profile picture.</p>
            <p><strong>Your comics.</strong> When you are signed in, we store your story ideas, the names and descriptions of characters and places, storyboards, words, translations, drawings and narration.</p>
            <p><strong>Your photos.</strong> The Studio keeps original photos in your browser, on the device you added them on. It does not save them to your account. Drawings made from a photo are saved to your account, along with written descriptions of the people in it, such as their hair, build and clothes. The earlier Studio, which you can still open for older comics, works differently: photos you add to a character there are saved to your account.</p>
            <p><strong>Payments.</strong> Stripe collects your card details on its own pages. We never see your full card number. We keep your plan, your token balance, Stripe’s customer and payment numbers, and the dates and amounts of tokens you bought.</p>
            <p><strong>How you use the AI features.</strong> For each request we record your email address, the kind of job, the AI model, its size and cost, and the time.</p>
            <p><strong>Technical information.</strong> Our servers and hosting company handle your IP address, browser type, the pages and features requested, and errors. We use this to run the site, limit abuse and fix problems.</p>
            <p><strong>Messages.</strong> What you write when you email us.</p>

            <h2>2. How we use it</h2>
            <p>We use this information to make, save and share your comics, run your account, take payments, count tokens, send emails about your account such as password resets, answer you, prevent abuse, fix problems and meet legal duties. We do not use your photos or comics to train AI models of our own, or to advertise.</p>

            <h2>3. AI companies that receive your content</h2>
            <p>Making a comic means sending parts of it to an AI company. It receives your words, and for some jobs the photos and drawings you chose for that job. We do not add your name or email address, but names you write in a story are sent as part of it. You can see and change which service does each job in the Studio.</p>
            <ul>
                <li><strong>OpenAI</strong> reads photos, writes, translates, finds where to place speech bubbles and reads aloud. It can also draw. It says it does not train on what apps like ours send, and keeps it for up to 30 days to check for abuse. It can keep pictures flagged as child sexual abuse material longer.</li>
                <li><strong>Black Forest Labs</strong> (FLUX) draws the pictures unless you pick another service. It receives descriptions, drawings and the photos used for a character or place. Its terms let it keep and use what it receives, and the pictures it makes, <strong>to train and improve its AI, with no end date</strong>. We cannot take that back for you afterwards. To avoid it, choose OpenAI for drawing before you draw.</li>
                <li><strong>Anthropic</strong> (Claude) can read photos and write if you pick it. It says it deletes what it receives within 30 days, except where its safety rules or the law require longer.</li>
                <li><strong>Google</strong> receives your content only if you enter your own Google AI key in the earlier Studio. Your own agreement with Google then applies.</li>
            </ul>

            <h2>4. Faces in photos</h2>
            <p>To keep a character looking the same, AI services look at the people in the photos you choose, and return a written description, where each person’s face is in the photo, and drawings. The Studio uses this to crop photos and draw your comic. We do not use it to find out who someone is, we do not match faces against any database, and we do not create a faceprint. Face positions and descriptions are kept with your comic and are deleted with it. Only add photos of people who have agreed to this.</p>

            <h2>5. Other companies that help us</h2>
            <ul>
                <li><strong>Vercel</strong> hosts the website and keeps server logs.</li>
                <li><strong>Neon</strong> stores accounts, comics and drawings, and handles sign-in.</li>
                <li><strong>Stripe</strong> takes payments and keeps receipts.</li>
                <li><strong>Resend</strong> delivers our emails.</li>
                <li><strong>Google</strong> handles Google sign-in, if you use it, and supplies fonts to our pages.</li>
                <li><strong>Tailwind CSS and SendPut</strong> are contacted by our pages to load scripts for the site’s styling and for search engines. The earlier Studio also loads sample pictures from <strong>Unsplash</strong>. Like any site your browser contacts, they receive your IP address and browser type.</li>
            </ul>
            <p>We may also share information when the law requires it, to protect someone’s safety or our rights, or with a new owner if the business is sold. In that case this policy keeps applying until you are told otherwise.</p>

            <h2>6. Reading links</h2>
            <p>Comics are private until you turn on a reading link. Anyone who has the link can then read the comic, without signing in, and can pass the link on. The link never shows your original photos, but it does show drawings of people. You can turn it off at any time. We cannot take back copies people have already made.</p>

            <h2>7. Children</h2>
            <p>Accounts are for people aged 13 and over. We do not knowingly collect personal information from children under 13. A parent or guardian can use their own account to make a comic with a child. If you think a child under 13 has an account, write to <Mail /> and we will delete it.</p>
            <p>Before reading photos, the Studio asks whether anyone in them is under 18. If you say yes, the photos are not sent to an AI company, and the drawings are made from your written description instead. The earlier Studio does not ask, so do not add photos of anyone under 18 there. A parent or guardian can ask us to show or delete what we hold about their child.</p>

            <h2>8. What is kept in your browser</h2>
            <p>We use one kind of cookie, to keep you signed in. Your browser’s own storage also holds your comics and photos on this device, your open tabs, your choice of AI services, and your name, email address and token balance while you are signed in. A copy of our pages is kept so the site can open without a connection.</p>
            <p>Signing out does not remove comics and photos from the browser. On a shared device, delete them in the Studio or clear this site’s data in the browser settings. Clearing it also removes any photo or comic that is not saved to your account.</p>

            <h2>9. How long we keep it</h2>
            <ul>
                <li><strong>Comics and drawings</strong> stay until you delete them or your account. Drawings a comic no longer uses are cleared from time to time.</li>
                <li><strong>Your account</strong> stays until you ask us to delete it.</li>
                <li><strong>Payment and usage records</strong> can stay after the account is deleted, for as long as we need them for tax, accounting, refunds and disputes.</li>
                <li><strong>Backups and logs</strong> at our hosting companies can hold deleted information for a short time longer.</li>
            </ul>

            <h2>10. Your choices and rights</h2>
            <p>You can change your name and delete comics yourself. To get a copy of your information, correct it, or delete your account, write to <Mail /> from the address on your account. We may ask you to confirm it is you. We answer within 30 days, wherever you live, and we will not treat you worse for asking. Someone you authorize can write on your behalf. If we say no, you can reply and ask us to look again.</p>
            <p>If you appear in someone else’s comic and did not agree to it, write to us with the link and we will look into it.</p>
            <p><strong>In the European Economic Area, the United Kingdom and Switzerland,</strong> you can also object to or limit how we use your information, take back a consent, and complain to your data protection authority. We use your information to provide the service you asked for, because you agreed (such as when you choose photos for the AI to read), for our legitimate interest in keeping the service safe and working, and to meet legal duties.</p>

            <h2>11. Where it is kept, and security</h2>
            <p>We run the service from the United States, and the companies above may handle information in other countries, where privacy laws can differ from yours. Connections to the site are encrypted, and only you can open your saved comics unless you share a link. People who run Story.Menu can reach stored information when they need to, for example to help you or look into abuse. No service is perfectly secure. If a breach affects you, we will tell you as the law requires.</p>

            <h2>12. Changes</h2>
            <p>When we change this policy we change the date at the top. If a change matters, such as a new use of your photos, we will email account holders before it takes effect.</p>

            <h2>13. Contact</h2>
            <p>AB Global Consulting, doing business as Story.Menu. Email: <Mail /></p>
        </LegalPageLayout>
    );
};

export const TermsOfService = () => {
    return (
        <LegalPageLayout title="Terms of Service" lastUpdated={UPDATED}>
            <p>These terms are an agreement between you and AB Global Consulting, doing business as Story.Menu (“we”). They cover www.story.menu and everything in it. By creating an account or using the service, you agree to them. If you do not agree, please do not use it. Our <a href="/privacy">Privacy Policy</a> explains what happens to your information.</p>

            <h2>1. Who can use Story.Menu</h2>
            <p>You must be at least 13 to have an account. If you are under 18, you need a parent or guardian’s permission, and they agree to these terms for you. Only adults can buy plans or tokens. Children under 13 can make comics together with a parent or guardian, on the adult’s account.</p>

            <h2>2. Your account</h2>
            <p>Give a real email address, keep your password to yourself, and tell us at <Mail /> if someone else gets in. You are responsible for what happens on your account.</p>

            <h2>3. Your words and photos</h2>
            <p>What you add stays yours. You let us store it, change it and send it to the services listed in the Privacy Policy, so that we can make, save and share your comics. This permission ends when you delete the content, except for copies the Privacy Policy describes.</p>
            <p>The company that draws by default, Black Forest Labs, may also use what it receives to train its AI, and that permission has no end date. You agree to this when you use it to draw. You can choose another drawing service first.</p>
            <p>You promise that:</p>
            <ul>
                <li>you made what you add, or have permission to use it;</li>
                <li>everyone who can be recognized in a photo or description has agreed to be sent to these AI services and drawn in your comic, and you have a record of that, such as a message from them;</li>
                <li>you answer truthfully when the Studio asks whether anyone in the photos is under 18, and you do not add photos of anyone under 18 in the earlier Studio.</li>
            </ul>

            <h2>4. What the AI makes</h2>
            <p>Between you and us, the comics you make are yours, on every plan and on free tokens. You may use them for personal or business purposes, as long as you follow these terms and the law. We claim no ownership of them.</p>
            <ul>
                <li>AI can make mistakes, draw people differently from how they look, or make something you did not ask for. Check a comic before you share or sell it.</li>
                <li>Other people may get similar results, and the law in many places does not give full copyright to work made by AI. We cannot promise that a comic can be protected, or that it does not resemble someone else’s work.</li>
                <li>Do not present a comic, or the AI narrator’s voice, as a real recording or photo of events.</li>
            </ul>

            <h2>5. What is not allowed</h2>
            <p>Do not use Story.Menu to make, add or share:</p>
            <ul>
                <li>anything that sexualizes or exploits children. We report it to the authorities;</li>
                <li>sexual, intimate, degrading or misleading pictures of a real person;</li>
                <li>content that impersonates, harasses, threatens or defames someone, or promotes hatred, violence, terrorism or self-harm;</li>
                <li>fraud, false information meant to deceive, or political campaign material;</li>
                <li>anything that breaks the law or uses someone else’s work, characters or trademarks without permission.</li>
            </ul>
            <p>Also do not break into or overload the service, get around token limits, collect data from it automatically, resell access to it, identify people from their faces, remove marks that show a picture was made by AI, or use what it makes to train a competing AI model. The rules of the AI companies in our Privacy Policy apply to what you send them too.</p>

            <h2>6. Tokens</h2>
            <p>AI features cost tokens. The Studio and the <a href="/pricing">price page</a> show what things cost. New accounts get {FREE_TOKENS} free tokens, once per person. Tokens do not expire while your account is open. They are not money, cannot be exchanged for cash, and cannot be moved to another account. If a drawing or another AI request fails, its tokens go back to your account. A drawing that works but is not what you hoped for still costs its tokens.</p>

            <h2>7. Plans, renewal and cancelling</h2>
            <ul>
                <li><strong>Monthly plans renew automatically.</strong> We charge your card the plan’s price when you subscribe and again every month, until you cancel. Each payment adds that plan’s tokens.</li>
                <li><strong>Cancel at any time</strong> in the Studio, under “Plans and tokens”, then “Card, receipts and cancelling”. Your plan runs to the end of the month you paid for, there are no more charges, and you keep your tokens.</li>
                <li><strong>Changing plans</strong> charges the new plan’s full price at once and starts a new month that day. The rest of the old month is not refunded. Your tokens stay.</li>
                <li><strong>If a payment fails,</strong> Stripe tries again over several days. If it still fails, the plan ends.</li>
                <li><strong>Price changes</strong> do not apply to a plan you already have unless we email you at least 30 days before, so that you can cancel first.</li>
                <li><strong>Token packs</strong> are paid once and do not renew.</li>
            </ul>
            <p>Prices are in US dollars. Tax is added only where we have to collect it, and is shown before you pay.</p>

            <h2>8. Refunds</h2>
            <p>Payments are not refundable, except where the law gives you that right. If you were charged by mistake, or paid and did not get your tokens, write to <Mail /> and we will put it right. When a payment is fully refunded or disputed with your bank, the tokens it added are taken back.</p>

            <h2>9. Sharing, and reporting a problem</h2>
            <p>You decide who gets a reading link, and you are responsible for what you share.</p>
            <ul>
                <li><strong>Intimate pictures shared without consent,</strong> real or made by AI: write to <Mail /> with the link, a sentence saying you did not agree to it, and your name. We remove them within 48 hours of a valid request.</li>
                <li><strong>Copyright:</strong> follow the steps on our <a href="/dmca">Copyright page</a>. We close the accounts of people who keep infringing.</li>
                <li><strong>Anything else</strong> that breaks these terms: write to <Mail /> with the link.</li>
            </ul>

            <h2>10. Ending your account</h2>
            <p>You can stop at any time. To have your account deleted, write to <Mail />. This also ends your plan and removes your comics and any tokens left, so download what you want to keep first. We may remove content, or suspend or close an account, if you break these terms, put others at risk, or the law requires it. Where we can, we will tell you why, and you can ask us to look again.</p>

            <h2>11. The service itself</h2>
            <p>The site, its design and its code belong to us or to those who license them to us. We may change or stop features, and AI services we depend on may change too. If we close Story.Menu, we will give you notice where we can, so that you can download your comics. Keep your own copies of work that matters to you.</p>

            <h2>12. No warranty</h2>
            <p>As far as the law allows, Story.Menu is provided “as is” and “as available”, without warranties of any kind, including implied warranties of merchantability, fitness for a particular purpose and non-infringement. We do not promise that it will always work or be free of errors.</p>

            <h2>13. Limits on what we owe</h2>
            <p>As far as the law allows, we are not liable for indirect or consequential losses, or for lost profits, data or business. Our total liability for all claims about the service is limited to what you paid us in the 12 months before the claim, or 100 US dollars if that is more. Nothing in these terms limits rights or liability that the law does not let us limit, and some places give consumers more rights than this.</p>
            <p>If someone makes a claim against us because of content you added or shared, or because you broke these terms, you agree to cover the reasonable costs that result, as far as the law allows.</p>

            <h2>14. Disagreements</h2>
            <p>Please write to us first, and give us 30 days to sort it out. These terms follow the laws of the US state where AB Global Consulting is based, and its courts decide disputes. If you are a consumer, you keep the protections and the courts that the law where you live gives you.</p>

            <h2>15. Changes and other points</h2>
            <p>When we change these terms we change the date at the top. We email account holders at least 30 days before a change that matters. If you keep using the service after that, the new terms apply. If one part of these terms cannot be enforced, the rest still does. If we do not enforce something at once, we can still do so later. You may not transfer this agreement; we may transfer it to a company that takes over Story.Menu.</p>

            <h2>16. Contact</h2>
            <p>AB Global Consulting, doing business as Story.Menu. Email: <Mail /></p>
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
            <p>Contact: <Mail /></p>
        </LegalPageLayout>
    );
};

export const LegalPages = {
    PrivacyPolicy,
    TermsOfService,
    CookiePolicy,
    DMCA
};
