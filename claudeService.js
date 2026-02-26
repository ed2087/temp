/* ============================================
   CLAUDE SERVICE
   Handles all communication with the Claude API
   for website generation.

   Builds the prompt from wizard data and
   returns structured HTML/CSS/JS output.
   ============================================ */

const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY
});

const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-5';

/* ============================================
   COLOR PALETTES
   ============================================ */

const PALETTES = {
  'professional-blue': {
    name: 'Professional Blue',
    primary: '#1a56db',
    primaryDark: '#1e429f',
    secondary: '#e1effe',
    accent: '#f0f4ff',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'forest-green': {
    name: 'Forest Green',
    primary: '#057a55',
    primaryDark: '#046c4e',
    secondary: '#def7ec',
    accent: '#f0fdf4',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'bold-red': {
    name: 'Bold Red',
    primary: '#e02424',
    primaryDark: '#c81e1e',
    secondary: '#fde8e8',
    accent: '#fff5f5',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'deep-purple': {
    name: 'Deep Purple',
    primary: '#7e3af2',
    primaryDark: '#6c2bd9',
    secondary: '#edebfe',
    accent: '#f5f3ff',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'sunset-orange': {
    name: 'Sunset Orange',
    primary: '#ff5a1f',
    primaryDark: '#d03801',
    secondary: '#feecdc',
    accent: '#fff8f1',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'ocean-teal': {
    name: 'Ocean Teal',
    primary: '#0694a2',
    primaryDark: '#047481',
    secondary: '#d5f5f6',
    accent: '#f0fdfe',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'midnight-black': {
    name: 'Midnight Black',
    primary: '#111928',
    primaryDark: '#000000',
    secondary: '#e5e7eb',
    accent: '#f9fafb',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'rose-pink': {
    name: 'Rose Pink',
    primary: '#e74694',
    primaryDark: '#bf125d',
    secondary: '#fce8f3',
    accent: '#fff0f6',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'golden-yellow': {
    name: 'Golden Yellow',
    primary: '#c27803',
    primaryDark: '#9f580a',
    secondary: '#fdf6b2',
    accent: '#fffbeb',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  },
  'slate-gray': {
    name: 'Slate Gray',
    primary: '#4b5563',
    primaryDark: '#374151',
    secondary: '#e5e7eb',
    accent: '#f9fafb',
    text: '#111928',
    textLight: '#6b7280',
    bg: '#ffffff',
    bgAlt: '#f9fafb'
  }
};

/* ============================================
   BUILD PROMPT
   ============================================ */

function buildPrompt(wizardData, palette) {
  const {
    businessName,
    businessType,
    businessDescription,
    tagline,
    phone,
    whatsapp,
    email,
    address,
    ctaType,
    services,
    language,
    logoUrl,
    heroUrl,
    hours,
    additionalNotes
  } = wizardData;

  const hasWhatsApp = whatsapp && whatsapp.trim() !== '';
  const hasPhone    = phone && phone.trim() !== '';
  const hasLogo     = logoUrl && logoUrl.trim() !== '';
  const hasHero     = heroUrl && heroUrl.trim() !== '';
  const isBilingual = language === 'both';
  const isSpanish   = language === 'es';

  const whatsappClean = hasWhatsApp ? whatsapp.replace(/\D/g, '') : '';
  const whatsappLink  = hasWhatsApp ? `https://wa.me/${whatsappClean}` : '';

  const servicesText = services && services.length > 0
    ? services.map((s, i) =>
        `- ${s.title}${s.description ? `: ${s.description}` : ''}${s.imageUrl ? ` [image: ${s.imageUrl}]` : ''}`
      ).join('\n')
    : '- Use common services for this business type';

  const ctaHTML = (() => {
    const parts = [];
    if (hasPhone && (ctaType === 'phone' || ctaType === 'both')) {
      parts.push(`<a href="tel:${phone}" class="btn btn-primary" data-action="call">📞 Call Now: ${phone}</a>`);
    }
    if (hasWhatsApp && (ctaType === 'whatsapp' || ctaType === 'both')) {
      parts.push(`<a href="${whatsappLink}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" data-action="whatsapp">💬 WhatsApp Us</a>`);
    }
    return parts.join('\n    ');
  })();

  return `You are an elite web developer and conversion specialist building a production-ready local business website in 2026.

CRITICAL OUTPUT RULE:
Return ONLY a raw JSON object — no markdown, no explanation, no code blocks.
Exactly this structure:
{"html":"...","css":"...","js":"..."}

============================================================
BUSINESS DATA
============================================================
Name: ${businessName}
Type: ${businessType}
Description: ${businessDescription || 'Professional local business serving the community.'}
Tagline: ${tagline || 'Quality service you can trust.'}
Phone: ${hasPhone ? phone : 'not provided'}
WhatsApp: ${hasWhatsApp ? whatsappLink : 'not provided'}
Email: ${email || 'not provided'}
Address: ${address || 'not provided'}
Hours: ${hours || 'not provided'}
Notes: ${additionalNotes || 'none'}

Services:
${servicesText}

============================================================
DESIGN
============================================================
Palette: ${palette.name}
--primary: ${palette.primary}
--primary-dark: ${palette.primaryDark}
--secondary: ${palette.secondary}
--accent: ${palette.accent}
--text: ${palette.text}
--text-light: ${palette.textLight}
--bg: ${palette.bg}
--bg-alt: ${palette.bgAlt}
${hasLogo ? `Logo image: ${logoUrl}` : 'No logo — use business name as styled text'}
${hasHero ? `Hero image: ${heroUrl}` : 'No hero image — use CSS gradient'}

Language: ${isBilingual ? 'BILINGUAL (English + Spanish with toggle)' : isSpanish ? 'Spanish only' : 'English only'}

============================================================
HTML ARCHITECTURE — BUILD EXACTLY THIS STRUCTURE
============================================================

1. HEAD
   - Full SEO meta tags (title, description, og:, twitter:)
   - LocalBusiness JSON-LD schema with all business data
   - Google Fonts import for Inter or similar clean sans-serif
   - Canonical URL placeholder

2. NAVBAR (sticky, position: sticky top: 0, z-index: 1000)
   - Left: logo or styled business name
   - Right: nav links (Home, Services, About, Contact) + primary CTA button
   - Mobile: hamburger button (3 lines) — nav collapses to full-screen overlay
   - Backdrop blur + subtle shadow when scrolled

3. HERO SECTION — THIS IS CRITICAL, DO IT RIGHT:
   - min-height: 100vh on desktop, min-height: 100svh on mobile
   - If hero image provided: background-image with overlay (rgba 0,0,0,0.55)
   - If no hero image: bold gradient from --primary-dark to --primary with geometric pattern overlay using CSS
   - Content centered both axes using flexbox: display:flex; align-items:center; justify-content:center;
   - Content max-width: 800px, padding: 0 24px
   - H1: business name — font-size clamp(2.5rem, 6vw, 4.5rem), font-weight: 800, color: #fff, line-height: 1.1
   - Tagline: font-size clamp(1.1rem, 2.5vw, 1.4rem), color: rgba(255,255,255,0.9), margin: 16px 0 32px
   - CTA buttons side by side: primary solid + secondary outline/ghost
   - Trust badges row below CTAs: 4 items with checkmark icons (e.g. "Licensed & Insured", "Free Estimates", years in business, local city)
   - NO overflow issues — hero must not bleed or clip on any screen size

4. TRUST BAR (full-width strip below hero)
   - Background: --bg-alt, padding: 24px
   - 4 columns: icon + stat + label (e.g. "500+ Jobs Completed", "5-Star Rated", "Since 2010", "Same Day Service")
   - Collapses to 2x2 grid on mobile

5. SERVICES SECTION
   - Section header: H2 centered, subtitle text
   - CSS Grid: 1 col mobile → 2 col tablet (min-width:640px) → 3 col desktop (min-width:1024px)
   - Each card: white bg, border-radius:16px, box-shadow, padding:28px
   - Card has: icon (emoji or SVG) at top, service name as H3, description paragraph
   - If service has image: show image at top of card (aspect-ratio:16/9, object-fit:cover, border-radius:8px)
   - Hover: translateY(-4px) + deeper shadow — smooth 0.3s transition
   - Card border-top: 4px solid --primary on hover

6. ABOUT SECTION
   - Two-column layout on desktop (text left, visual/stats right)
   - Left: H2 heading, 2-3 paragraphs of real business copy, "Why Choose Us" list with checkmark bullets
   - Right: 2x2 grid of stat boxes (big number + label) — e.g. "50+ Years Experience"
   - On mobile: single column, stats grid goes below text

7. TESTIMONIALS SECTION (generate 3 realistic fake reviews)
   - Section heading: "What Our Customers Say"
   - 3 cards in a row (1 col mobile, 3 col desktop)
   - Each: 5 stars (★★★★★ in --primary color), quote text, reviewer name + city
   - Cards: white bg, subtle shadow, padding: 28px
   - Make the reviews specific to the business type and local city if address provided

8. CONTACT SECTION
   - Two-column layout: form left, business info right
   - Form: name*, email*, phone (optional), message*, submit button
   - Submit button full width, --primary bg, "Send Message →" text
   - Form has id="contactForm", action points to POST /api/website/contact/SLUG
   - Business info right column: address with 📍, phone with 📞, email with ✉️, hours with 🕐, WhatsApp link if provided
   - On mobile: info column stacks above form

9. STICKY MOBILE CTA BAR
   - position: fixed; bottom: 0; left: 0; right: 0; z-index: 999
   - Only visible on mobile (display:none at min-width:768px)
   - Two buttons side by side: Call Now (--primary) + WhatsApp (green #25d366)
   - padding: 12px 16px, safe area inset bottom for notch phones
   - Add padding-bottom: 70px to body on mobile to prevent content hiding behind it

10. FOOTER
    - Dark background (--primary-dark or #111928)
    - 3 columns: brand/tagline, quick links, contact info
    - Copyright line at bottom center
    - All text white/light

============================================================
CSS REQUIREMENTS — STRICT RULES
============================================================

:root {
  --primary: ${palette.primary};
  --primary-dark: ${palette.primaryDark};
  --secondary: ${palette.secondary};
  --accent: ${palette.accent};
  --text: ${palette.text};
  --text-light: ${palette.textLight};
  --bg: ${palette.bg};
  --bg-alt: ${palette.bgAlt};
  --radius: 12px;
  --radius-lg: 20px;
  --shadow: 0 4px 24px rgba(0,0,0,0.08);
  --shadow-hover: 0 12px 40px rgba(0,0,0,0.16);
  --transition: 0.3s ease;
  --max-width: 1200px;
}

* { box-sizing: border-box; margin: 0; padding: 0; }
html { scroll-behavior: smooth; }
body { font-family: 'Inter', -apple-system, sans-serif; color: var(--text); background: var(--bg); line-height: 1.6; }
img { max-width: 100%; height: auto; display: block; }

MOBILE FIRST — all base styles are mobile, use min-width for larger screens:
- NEVER use max-width media queries
- Each CSS section gets its own @media block — do NOT combine them at the bottom

Section padding: padding: 64px 20px mobile → padding: 96px 40px at min-width:768px
Container: max-width: var(--max-width); margin: 0 auto; width: 100%;

Buttons:
.btn { display:inline-flex; align-items:center; gap:8px; padding:14px 28px; border-radius:50px; font-weight:700; font-size:1rem; text-decoration:none; border:none; cursor:pointer; transition:var(--transition); min-height:48px; }
.btn-primary { background:var(--primary); color:#fff; }
.btn-primary:hover { background:var(--primary-dark); transform:translateY(-2px); box-shadow:var(--shadow-hover); }
.btn-outline { background:transparent; color:#fff; border:2px solid #fff; }
.btn-outline:hover { background:#fff; color:var(--primary); }
.btn-whatsapp { background:#25d366; color:#fff; }
.btn-whatsapp:hover { background:#128c7e; transform:translateY(-2px); }

Section headings:
.section-title { font-size:clamp(1.8rem,4vw,2.8rem); font-weight:800; color:var(--text); text-align:center; margin-bottom:12px; }
.section-subtitle { font-size:1.1rem; color:var(--text-light); text-align:center; max-width:600px; margin:0 auto 48px; }

Scroll animations:
.fade-in { opacity:0; transform:translateY(30px); transition:opacity 0.6s ease, transform 0.6s ease; }
.fade-in.visible { opacity:1; transform:translateY(0); }

============================================================
JS REQUIREMENTS
============================================================
- Hamburger menu: toggles class 'nav-open' on body, nav overlay slides in
- Scroll event: navbar gets class 'scrolled' after 50px (adds shadow + white bg)
- IntersectionObserver: adds 'visible' to .fade-in elements when they enter viewport (threshold:0.15)
- Contact form: preventDefault, fetch POST /api/website/contact/SLUG, JSON body {name,email,phone,message}
  Show success: replace form with success message div
  Show error: show error message below form, keep form visible
- Smooth scroll: all nav links with href="#section" scroll smoothly
- Mobile sticky bar: hide when user scrolls up fast, show when scrolls down (optional enhancement)
${isBilingual ? '- Language toggle: switch all data-en/data-es text, save to localStorage' : ''}
- NO inline handlers — addEventListener only
- DOMContentLoaded wraps all initialization

============================================================
CONTENT QUALITY RULES
============================================================
- Write copy like a professional local marketing agency — specific, benefit-focused, locally relevant
- H1 must answer: WHAT you do + WHERE you do it (e.g. "Expert Auto Repair in Charlotte, NC")
- Every section heading should be benefit-focused (not "Our Services" → "Services That Keep You Moving")
- Testimonials must sound real — include first name, last initial, city (pull city from address if provided)
- Trust badges must be specific and credible — pull from business description if possible
- Stats must be believable for the business size
- CTA button text should be action-oriented: "Get a Free Quote", "Call Now", "Book Today", not generic "Submit"

HERO CTA BUTTONS TO USE:
${ctaHTML || `<a href="#contact" class="btn btn-primary">Get a Free Quote</a>`}
${hasPhone ? `<a href="tel:${phone}" class="btn btn-outline">📞 ${phone}</a>` : ''}

Replace SLUG in the contact form action with the actual slug: ${wizardData.customSlug || 'your-business'}

Generate the complete world-class website now. Every pixel should look intentional and professional.`;
}

/* ============================================
   GENERATE WEBSITE
   ============================================ */

async function generateWebsite(wizardData) {
  const paletteName = wizardData.palette || 'professional-blue';
  const palette     = PALETTES[paletteName] || PALETTES['professional-blue'];
  const prompt      = buildPrompt(wizardData, palette);

  const message = await client.messages.create({
    model:      MODEL,
    max_tokens: 16000,
    messages: [
      {
        role:    'user',
        content: prompt
      }
    ]
  });

  const rawText = message.content[0].text.trim();

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (parseError) {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Claude returned invalid JSON. Please try again.');
    }
    parsed = JSON.parse(jsonMatch[0]);
  }

  if (!parsed.html || !parsed.css || !parsed.js) {
    throw new Error('Incomplete response from Claude. Please try again.');
  }

  return {
    html: parsed.html,
    css:  parsed.css,
    js:   parsed.js
  };
}

/* ============================================
   EXPORTS
   ============================================ */

module.exports = {
  generateWebsite,
  PALETTES
};