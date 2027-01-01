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

// These pages describe what the app really does. When a service, a price rule or what is stored changes, change them too.
const UPDATED = 'January 1, 2027', COPYRIGHT_UPDATED = 'December 26, 2026';
const Mail = () => <a href="mailto:admin@story.menu">admin@story.menu</a>;

export const PrivacyPolicy = () => {
    return (
        <LegalPageLayout title="Privacy Policy" lastUpdated={UPDATED}>
            <p>Story.Menu is run by AB Global Consulting LLC, doing business as Story.Menu (“we”). This policy says what we collect when you use www.story.menu, why, who else receives it, and what you can ask us to do. Questions go to <Mail />.</p>

            <h2>The short version</h2>
            <ul>
                <li>In the Studio, your original photos stay in your browser. The photos you choose to use are sent to AI companies that read and draw them.</li>
                <li>One of those companies, Black Forest Labs, may use what it receives to train its AI.</li>
                <li>When you tell the Studio that someone in a photo is under 18, that photo is not sent to any AI company, even if there are adults in it too.</li>
                <li>We do not show ads, and we do not sell your personal information for money.</li>
                <li>You can delete your account in the Studio at any time, and ask us for a copy of your information.</li>
            </ul>

            <h2>1. What we collect</h2>
            <p><strong>Your account.</strong> Your name, email address and password. The password is stored only in a scrambled form. If you sign in with Google, Google gives us your name, email address and profile picture.</p>
            <p><strong>Your age.</strong> We ask for your date of birth to check that you are 18 or over. We do not keep the date. For an account we keep only the result of the check and when it was made.</p>
            <p><strong>Your comics.</strong> When you are signed in, we store your story ideas, the names and descriptions of characters and places, storyboards, words, translations, drawings and narration. If you sign a story, we also store the name and profile links you typed for it.</p>
            <p><strong>Your photos.</strong> The Studio keeps original photos in your browser, on the device you added them on. It does not save them to your account. Drawings made from a photo are saved to your account, along with written descriptions of the people in it, such as their hair, build and clothes.</p>
            <p><strong>Payments.</strong> Stripe collects your card details on its own pages. We never see your full card number. We keep your plan, your token balance, Stripe’s customer and payment numbers, and the dates and amounts of tokens you bought.</p>
            <p><strong>How you use the AI features.</strong> For each request we record your email address, the kind of job, the AI model, its size and cost, and the time.</p>
            <p><strong>Technical information.</strong> Our servers and hosting company handle your IP address, browser type, the pages and features requested, and errors. When a page breaks, it sends us a short description of the error. We use this to run the site, limit abuse and fix problems.</p>
            <p><strong>Visit counts.</strong> We count how many times our pages are opened, and keep only the totals for each day. We do not use cookies for this, and the totals do not show who visited.</p>
            <p><strong>Messages.</strong> What you write when you email us.</p>

            <h2>2. How we use it</h2>
            <p>We use this information to make, save and share your comics, check that you are old enough, run your account, take payments, count tokens, send emails about your account such as confirmation codes and password resets, answer you, prevent abuse, fix problems and meet legal duties. We do not use your photos or comics to train AI models of our own, or to advertise.</p>

            <h2>3. AI companies that receive your content</h2>
            <p>Making a comic means sending parts of it to an AI company. It receives your words, and for some jobs the photos and drawings you chose for that job. We do not add your name or email address, but names you write in a story are sent as part of it. You can see and change which service does each job in the Studio.</p>
            <ul>
                <li><strong>OpenAI</strong> reads photos, writes, translates, finds where to place speech bubbles and reads aloud. It can also draw. It says it does not train on what apps like ours send, and keeps it for up to 30 days to check for abuse. It can keep pictures flagged as child sexual abuse material longer.</li>
                <li><strong>Black Forest Labs</strong> (FLUX) draws the pictures unless you pick another service. It receives descriptions, drawings and the photos used for a character or place. Its terms let it keep and use what it receives, and the pictures it makes, <strong>to train and improve its AI, with no end date</strong>. We cannot take that back for you afterwards. To avoid it, choose OpenAI for drawing before you draw.</li>
                <li><strong>Anthropic</strong> (Claude) can read photos and write if you pick it. It says it deletes what it receives within 30 days, except where its safety rules or the law require longer.</li>
            </ul>

            <h2>4. Faces in photos</h2>
            <p>To keep a character looking the same, AI services look at the people in the photos you choose, and return a written description, where each person’s face is in the photo, and drawings. The Studio uses this to crop photos and draw your comic. We do not use it to find out who someone is, we do not match faces against any database, and we do not create a faceprint. Face positions and descriptions are kept with your comic and are deleted with it. Only add photos of people who have agreed to this.</p>

            <h2>5. Other companies that help us</h2>
            <ul>
                <li><strong>Vercel</strong> hosts the website and keeps server logs.</li>
                <li><strong>Neon</strong> stores accounts, comics and drawings, and handles sign-in.</li>
                <li><strong>Stripe</strong> takes payments and keeps receipts.</li>
                <li><strong>Resend</strong> delivers our emails.</li>
                <li><strong>Google</strong> handles Google sign-in, if you use it.</li>
            </ul>
            <p>We may also share information when the law requires it, to protect someone’s safety or our rights, or with a new owner if the business is sold. In that case this policy keeps applying until you are told otherwise.</p>

            <h2>6. Reading links</h2>
            <p>Comics are private until you turn on a reading link. Anyone who has the link can then read the comic, without signing in, and can pass the link on. The link never shows your original photos, but it does show drawings of people. It also shows the name and profile links you typed under “Who made it”, and so do the PDF and the e-book. When the link is posted in a chat app or on a social site, that service can show the comic’s title, its first words and its cover or first drawing, and may keep its own copy. You can turn the link off at any time. We cannot take back copies people have already made.</p>

            <h2>7. Children</h2>
            <p>Story.Menu is for people aged 18 and over, and we do not knowingly let anyone younger use it or collect personal information from them. If someone gives a date of birth under 18 when they sign up, no account is made. If they already have an account, or came in with Google, the account is locked: its owner can only take a copy of what is in it or delete it, which also ends a paid plan. If you think someone under 18 has an account, write to <Mail /> and we will delete it.</p>
            <p>Adults can make stories with children in them. Before reading photos, the Studio asks whether anyone in them is under 18. If you say yes, a photo is only sent to an AI company after you confirm that everyone in it is 18 or over. The other photos are not sent, and the people in them are drawn from your written description instead. A parent or guardian can ask us to show or delete what we hold about their child.</p>

            <h2>8. What is kept in your browser</h2>
            <p>We use one kind of cookie, to keep you signed in. Your browser’s own storage also holds your comics and photos on this device, your open tabs, whether you passed the age check, your choice of AI services, and your name, email address and token balance while you are signed in. A copy of our pages is kept so the site can open without a connection.</p>
            <p>Signing out does not remove comics and photos from the browser. Deleting your account removes them from the browser you delete it in. On a shared device, delete them in the Studio or clear this site’s data in the browser settings. Clearing it also removes any photo or comic that is not saved to your account.</p>

            <h2>9. How long we keep it</h2>
            <ul>
                <li><strong>Comics and drawings</strong> stay until you delete them or your account. Drawings a comic no longer uses are cleared from time to time.</li>
                <li><strong>A new drawing</strong> is also kept on our server until your browser has it, so that it is not lost if your phone locks or the connection drops. If you do not come back for it, we stop offering it after 7 days, and clear it the next time the service makes a drawing.</li>
                <li><strong>Your account</strong> stays until you delete it.</li>
                <li><strong>Payment and usage records</strong> can stay after the account is deleted, for as long as we need them for tax, accounting, refunds and disputes. They include your email address, and we also use them to give free tokens only once per person. For that we also keep a scrambled form of each email address that received them.</li>
                <li><strong>Backups and logs</strong> at our hosting companies can hold deleted information for a short time longer.</li>
            </ul>

            <h2>10. Your choices and rights</h2>
            <p>You can change your name, delete comics and delete your account yourself. To delete your account, open “Account” in the Studio and choose “Delete my account”. This happens right away and cannot be undone. To get a copy of your information, correct it, or have us delete the account for you, write to <Mail /> from the address on your account. We may ask you to confirm it is you. We answer within 30 days, wherever you live, and we will not treat you worse for asking. Someone you authorize can write on your behalf. If we say no, you can reply and ask us to look again.</p>
            <p>If you appear in someone else’s comic and did not agree to it, write to us with the link and we will look into it.</p>
            <p><strong>In the European Economic Area, the United Kingdom and Switzerland,</strong> you can also object to or limit how we use your information, take back a consent, and complain to your data protection authority. We use your information to provide the service you asked for, because you agreed (such as when you choose photos for the AI to read), for our legitimate interest in keeping the service safe and working, and to meet legal duties.</p>

            <h2>11. Where it is kept, and security</h2>
            <p>We run the service from the United States, and the companies above may handle information in other countries, where privacy laws can differ from yours. Connections to the site are encrypted, and only you can open your saved comics unless you share a link. People who run Story.Menu can reach stored information when they need to, for example to help you or look into abuse. No service is perfectly secure. If a breach affects you, we will tell you as the law requires.</p>

            <h2>12. Changes</h2>
            <p>When we change this policy we change the date at the top. If a change matters, such as a new use of your photos, we will email account holders before it takes effect.</p>

            <h2>13. Contact</h2>
            <p>AB Global Consulting LLC, doing business as Story.Menu. Email: <Mail /></p>
        </LegalPageLayout>
    );
};

export const TermsOfService = () => {
    return (
        <LegalPageLayout title="Terms of Service" lastUpdated={UPDATED}>
            <p>These terms are an agreement between you and AB Global Consulting LLC, doing business as Story.Menu (“we”). They cover www.story.menu and everything in it. By creating an account or using the service, you agree to them. If you do not agree, please do not use it. Our <a href="/privacy">Privacy Policy</a> explains what happens to your information.</p>

            <h2>1. Who can use Story.Menu</h2>
            <p>You must be at least 18 to use Story.Menu, with or without an account. We ask for your date of birth, and you promise to give the real one. Do not let anyone under 18 use your account. If we learn that someone under 18 has an account, we lock or delete it. Anyone you send a reading link to can read that story without an account, so decide whether it suits their age before you share it.</p>

            <h2>2. Your account</h2>
            <p>Give a real email address, keep your password to yourself, and tell us at <Mail /> if someone else gets in. You are responsible for what happens on your account.</p>

            <h2>3. Your words and photos</h2>
            <p>What you add stays yours. You let us store it, change it and send it to the services listed in the Privacy Policy, so that we can make, save and share your comics. This permission ends when you delete the content, except for copies the Privacy Policy describes.</p>
            <p>The company that draws by default, Black Forest Labs, may also use what it receives to train its AI, and that permission has no end date. You agree to this when you use it to draw. You can choose another drawing service first.</p>
            <p>You promise that:</p>
            <ul>
                <li>you made what you add, or have permission to use it;</li>
                <li>everyone who can be recognized in a photo or description has agreed to be sent to these AI services and drawn in your comic, and you have a record of that, such as a message from them;</li>
                <li>you answer truthfully when the Studio asks whether anyone in the photos is under 18.</li>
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
            <p>AI features cost tokens. The Studio and the <a href="/pricing">price page</a> show what things cost. New accounts get {FREE_TOKENS} free tokens, once per person, after confirming their email address. To keep them free we limit how many free tokens can be spent across the service in a day. When that limit is reached, accounts that have never paid keep their tokens and can use them again the next day. Tokens do not expire while your account is open. They are not money, cannot be exchanged for cash, and cannot be moved to another account. If a drawing or another AI request fails, its tokens go back to your account. A drawing that works but is not what you hoped for still costs its tokens.</p>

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
            <p>You can stop at any time. To delete your account, open “Account” in the Studio and choose “Delete my account”, or write to <Mail />. This also ends your plan right away, without a refund for the rest of the month, and removes your comics and any tokens left, so download what you want to keep first. We may remove content, or suspend or close an account, if you break these terms, put others at risk, or the law requires it. Where we can, we will tell you why, and you can ask us to look again.</p>

            <h2>11. The service itself</h2>
            <p>The site, its design and its code belong to us or to those who license them to us. We may change or stop features, and AI services we depend on may change too. If we close Story.Menu, we will give you notice where we can, so that you can download your comics. Keep your own copies of work that matters to you.</p>

            <h2>12. No warranty</h2>
            <p>As far as the law allows, Story.Menu is provided “as is” and “as available”, without warranties of any kind, including implied warranties of merchantability, fitness for a particular purpose and non-infringement. We do not promise that it will always work or be free of errors.</p>

            <h2>13. Limits on what we owe</h2>
            <p>As far as the law allows, we are not liable for indirect or consequential losses, or for lost profits, data or business. Our total liability for all claims about the service is limited to what you paid us in the 12 months before the claim, or 100 US dollars if that is more. Nothing in these terms limits rights or liability that the law does not let us limit, and some places give consumers more rights than this.</p>
            <p>If someone makes a claim against us because of content you added or shared, or because you broke these terms, you agree to cover the reasonable costs that result, as far as the law allows.</p>

            <h2>14. Disagreements</h2>
            <p>Please write to us first, and give us 30 days to sort it out. These terms follow the laws of the State of Florida, USA, and the state and federal courts in Florida decide disputes. If you are a consumer, you keep the protections and the courts that the law where you live gives you.</p>

            <h2>15. Changes and other points</h2>
            <p>When we change these terms we change the date at the top. We email account holders at least 30 days before a change that matters. If you keep using the service after that, the new terms apply. If one part of these terms cannot be enforced, the rest still does. If we do not enforce something at once, we can still do so later. You may not transfer this agreement; we may transfer it to a company that takes over Story.Menu.</p>

            <h2>16. Contact</h2>
            <p>AB Global Consulting LLC, doing business as Story.Menu. Email: <Mail /></p>
        </LegalPageLayout>
    );
};

export const CookiePolicy = () => {
    return (
        <LegalPageLayout title="Cookie Policy" lastUpdated={UPDATED}>
            <p>This Cookie Policy explains how AB Global Consulting LLC, doing business as Story.Menu (“we”), uses cookies and similar technologies on www.story.menu. It is part of our <a href="/privacy">Privacy Policy</a>, which describes the other information we handle and your rights over it.</p>

            <h2>1. Summary</h2>
            <ul>
                <li>We use cookies only to sign you in and keep you signed in.</li>
                <li>We do not use analytics, advertising, social media or tracking cookies, and we do not allow other companies to set them on our pages.</li>
                <li>We count how many times our pages are opened, as totals for each day. This uses no cookies and stores nothing in your browser.</li>
                <li>Your browser also stores your work and settings on your device, so that the Studio can function.</li>
            </ul>

            <h2>2. What these technologies are</h2>
            <p><strong>Cookies</strong> are small text files that a website places in your browser, and that the browser sends back to that website with each request.</p>
            <p><strong>Browser storage</strong> (known as local storage, session storage, IndexedDB and cache storage) lets a website keep information on your device. Unlike a cookie, it is not sent to us automatically. In this policy, “similar technologies” means browser storage.</p>

            <h2>3. The cookies we use</h2>
            <p>All of our cookies are strictly necessary for signing in. They are set by www.story.menu itself (first-party cookies), are sent only over encrypted connections, and cannot be read by scripts on the page. Their names begin with “__Secure-neon-auth”, after Neon, the company that handles sign-in for us. A visitor who does not sign in receives none of them.</p>
            <ul>
                <li><strong>Session cookie</strong> (__Secure-neon-auth.session_token). It identifies your signed-in session, so that you do not have to enter your password on every page and nobody else can open your account. It lasts for 7 days and is renewed while you keep using the service. Signing out or deleting your account ends it.</li>
                <li><strong>Google sign-in cookies</strong> (such as __Secure-neon-auth.session_challenge). They are set only if you choose to sign in with Google. They confirm that the answer coming back from Google belongs to the request you made. They last for 10 minutes.</li>
            </ul>

            <h2>4. What is stored in your browser</h2>
            <p>The following is kept on your device and is used only to provide the service.</p>
            <ul>
                <li><strong>Your comics, drawings and original photos</strong> (IndexedDB). They are kept so that work is not lost without an account or a connection. This includes a note of any drawing that is still being made, so that the Studio can collect it when you come back. They remain until you delete the comic, delete your account in that browser, or clear the site’s data.</li>
                <li><strong>Your account details</strong> (local storage): your name, email address, plan and token balance, so that pages can show them. They are removed when you sign out.</li>
                <li><strong>Your place in the Studio</strong> (local and session storage): the comics open in tabs, the comic and page you were on, and your current draft. It is removed when you sign out. What is in session storage also ends when you close the browser tab.</li>
                <li><strong>Your choice of AI services</strong> (local storage). It remains until you clear the site’s data.</li>
                <li><strong>An idea you typed on the homepage, and the page to return to after signing in</strong> (session storage). Each is removed once it has been used, or when you close the browser tab.</li>
                <li><strong>Your answer to the age question</strong> (session storage): only whether you are 18 or over. It ends when you close the browser tab. If you create an account with Google, your date of birth is also kept there while you are at Google, and removed when you come back.</li>
                <li><strong>A copy of our own pages and files</strong> (cache storage), so that the site can open without a connection. It contains no account information and is replaced as the site is updated.</li>
            </ul>
            <p>If you used an earlier version of Story.Menu, your browser may still hold settings and drafts from it. Clearing the site’s data removes them.</p>

            <h2>5. Other companies</h2>
            <p>If you pay, or choose to sign in with Google, you go to a page run by Stripe or Google. Those companies set their own cookies on their own websites, under their own policies: <a href="https://stripe.com/legal/cookies-policy">Stripe</a> and <a href="https://policies.google.com/technologies/cookies">Google</a>. We do not control those cookies.</p>

            <h2>6. Consent and tracking signals</h2>
            <p>We do not show a cookie banner, because we use these technologies only to provide the service you ask for. We do not follow you across other websites, so signals such as “Do Not Track” and Global Privacy Control do not change how the site works. If we ever want to use cookies that are not strictly necessary, we will update this policy first, and ask for your consent where the law requires it.</p>

            <h2>7. How to control them</h2>
            <p>You can view, delete and block cookies and site data in your browser’s settings, usually under “Privacy” or “Site data”. Please note:</p>
            <ul>
                <li>If you block our cookies, you cannot sign in.</li>
                <li>If you delete our cookies, you are signed out in that browser.</li>
                <li>If you clear the site’s data, <strong>any photo or comic that is not saved to your account is permanently lost.</strong></li>
                <li>Signing out does not remove comics and photos from the browser. On a shared device, delete them in the Studio or clear the site’s data as well.</li>
            </ul>

            <h2>8. Changes</h2>
            <p>When we change this policy we change the date at the top. If a change matters, we will email account holders before it takes effect.</p>

            <h2>9. Contact</h2>
            <p>AB Global Consulting LLC, doing business as Story.Menu. Email: <Mail /></p>
        </LegalPageLayout>
    );
};

// Follows 17 U.S.C. § 512(c) and (g). The agent's details in section 2 must match the Copyright Office's directory.
export const DMCA = () => {
    return (
        <LegalPageLayout title="Copyright and DMCA Policy" lastUpdated={COPYRIGHT_UPDATED}>
            <p>AB Global Consulting LLC, doing business as Story.Menu (“we”), respects copyright and expects everyone who uses www.story.menu to do the same. This policy explains how to report copyright infringement under the United States Digital Millennium Copyright Act (“DMCA”), 17 U.S.C. § 512, and how to answer a report made about your work. It is part of our <a href="/terms">Terms of Service</a>.</p>
            <p>This page is general information and not legal advice. If you are not sure whether something infringes copyright, consider speaking to a lawyer before you send a notice.</p>

            <h2>1. What this policy covers</h2>
            <p>It covers material that people add to Story.Menu or make with it, such as photos, stories, drawings and comics shared through a reading link. Comics are private until their maker turns on a reading link, so a report will usually concern a comic that has been shared.</p>

            <h2>2. Where to send a notice</h2>
            <p>Send notices and counter-notices in writing to our Copyright Agent:</p>
            <p>Angel Burgos, Founder (Copyright Agent)<br />AB Global Consulting LLC, doing business as Story.Menu<br />PO Box 1500, Palm Coast, FL 32137, USA<br />Phone: <a href="tel:+18888873585">888-887-3585</a><br />Email: <Mail /></p>
            <p>Please put “DMCA notice” or “DMCA counter-notice” in the subject line. Use this contact for copyright matters only; section 9 covers other problems.</p>

            <h2>3. What a notice must contain</h2>
            <p>To be effective under the DMCA, your notice must include substantially all of the following:</p>
            <ol>
                <li>your physical or electronic signature, as the owner of the copyright or a person authorized to act for the owner. Your full name typed at the end of an email is acceptable to us as an electronic signature;</li>
                <li>identification of the copyrighted work that you say has been infringed or, if there are several, a representative list of them;</li>
                <li>identification of the material that you say is infringing, with enough information for us to find it. Please give the full reading link and say which pages, panels or characters are concerned;</li>
                <li>your contact information, such as your address, telephone number and email address;</li>
                <li>a statement that you have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law;</li>
                <li>a statement that the information in the notice is accurate and, under penalty of perjury, that you are authorized to act on behalf of the owner of the right that is allegedly infringed.</li>
            </ol>
            <p>Before sending a notice, consider whether the use may be allowed by law, for example as fair use.</p>

            <h2>4. What we do with a notice</h2>
            <ul>
                <li>When we receive a valid notice, we act expeditiously to remove the material or disable access to it.</li>
                <li>We take reasonable steps to tell the person who shared it promptly, and explain how to send a counter-notice.</li>
                <li>We may give that person a copy of your notice, including your name and contact information.</li>
                <li>If your notice identifies the work and the material and tells us how to reach you, but something else is missing, we will contact you so that you can complete it. We may be unable to act on a notice that lacks those details.</li>
            </ul>
            <p>Removing material is not a decision that anyone has infringed copyright.</p>

            <h2>5. Counter-notices</h2>
            <p>If your material was removed or disabled and you believe this was a mistake, or that the material was misidentified, you may send our Copyright Agent a counter-notice. It must include substantially all of the following:</p>
            <ol>
                <li>your physical or electronic signature;</li>
                <li>identification of the material that was removed or disabled, and the place where it appeared before, such as its reading link;</li>
                <li>a statement, under penalty of perjury, that you have a good faith belief that the material was removed or disabled as a result of mistake or misidentification;</li>
                <li>your name, address and telephone number;</li>
                <li>a statement that you consent to the jurisdiction of the Federal District Court for the judicial district in which your address is located or, if your address is outside the United States, for any judicial district in which we may be found, and that you will accept service of process from the person who sent the notice or that person’s agent.</li>
            </ol>

            <h2>6. What we do with a counter-notice</h2>
            <p>We promptly send a copy of a valid counter-notice, including your name and contact information, to the person who sent the original notice, and tell them that the material will be restored in 10 business days. We restore it not less than 10 and not more than 14 business days after we receive the counter-notice, unless our Copyright Agent is first told that the person has filed an action seeking a court order to stop the infringing activity. We may still keep material offline if it breaks our Terms of Service in another way.</p>

            <h2>7. Repeat infringers</h2>
            <p>We close, in appropriate circumstances, the accounts of people who repeatedly infringe copyright. We consider the notices received about an account, any counter-notices, and how serious the infringement was. We may also limit sharing, or close an account after a single serious case.</p>

            <h2>8. False claims</h2>
            <p>Under 17 U.S.C. § 512(f), a person who knowingly and materially misrepresents that material is infringing, or that it was removed by mistake or misidentification, may be liable for damages, including costs and attorneys’ fees. We may disregard notices that are abusive or plainly fraudulent.</p>

            <h2>9. Other problems</h2>
            <ul>
                <li><strong>Intimate pictures shared without consent,</strong> real or made by AI: follow the steps in section 9 of our <a href="/terms">Terms of Service</a>. We remove them within 48 hours of a valid request.</li>
                <li><strong>Trademarks, a person’s likeness, privacy, or anything else that breaks our terms:</strong> write to <Mail /> with the link and a short explanation. The DMCA process does not apply to these reports.</li>
            </ul>

            <h2>10. Your own comics</h2>
            <p>You are responsible for having permission to use what you add, including photos, stories and characters created by someone else. Asking the AI to draw a protected character does not give you the right to use it. Section 4 of our <a href="/terms">Terms of Service</a> explains who owns what you make, and the limits of copyright in work made by AI.</p>

            <h2>11. Records and changes</h2>
            <p>We keep notices, counter-notices and what we did about them for as long as we need them to apply this policy and to meet legal duties. When we change this policy we change the date at the top.</p>
        </LegalPageLayout>
    );
};

export const LegalPages = {
    PrivacyPolicy,
    TermsOfService,
    CookiePolicy,
    DMCA
};
