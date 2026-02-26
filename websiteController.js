/* ============================================
   WEBSITE CONTROLLER
   Handles all website builder logic.

   API Routes handled:
   GET    /api/website/me          — get user's website data
   POST   /api/website/generate    — generate with Claude
   POST   /api/website/save        — save wizard data without generating
   PATCH  /api/website/publish     — publish or unpublish
   PATCH  /api/website/slug        — update custom slug
   POST   /api/website/contact/:slug — contact form submission (public)
   GET    /api/website/leads       — get contact form leads
   PATCH  /api/website/leads/:id/read — mark lead as read
   GET    /api/website/analytics   — get analytics data

   Used by:
   - routes/website.js
   ============================================ */

const Website = require('../models/Website');
const User    = require('../models/User');
const { generateWebsite, PALETTES } = require('../services/claudeService');
const { logError } = require('../utils/errorLogger');
const nodemailer = require('nodemailer');

/* ============================================
   NODEMAILER TRANSPORTER
   Used for contact form email notifications
   ============================================ */

const transporter = nodemailer.createTransport({
  host:   process.env.MAIL_HOST,
  port:   parseInt(process.env.MAIL_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS
  }
});

/* ============================================
   GET MY WEBSITE
   Returns the user's website data including
   wizard data, status, and analytics summary
   ============================================ */

/**
 * Get current user's website
 * @route  GET /api/website/me
 * @access Private
 */
exports.getMyWebsite = async (req, res) => {
  try {
    const website = await Website.findOne({ userId: req.user._id });

    // No website yet — return empty state
    if (!website) {
      return res.status(200).json({
        success: true,
        website: null,
        palettes: PALETTES
      });
    }

    return res.status(200).json({
      success: true,
      website: {
        _id:             website._id,
        slug:            website.slug,
        status:          website.status,
        wizardData:      website.wizardData,
        hasGenerated:    website.generationCount > 0,
        lastGeneratedAt: website.lastGeneratedAt,
        dailyRemaining:  getRemainingGenerations(website),
        analytics: {
          pageViews:   website.analytics.pageViews,
          totalLeads:  website.analytics.totalLeads,
          dailyViews:  website.analytics.dailyViews.slice(-7),
          lastViewedAt: website.analytics.lastViewedAt
        }
      },
      palettes: PALETTES
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   GENERATE WEBSITE
   Sends wizard data to Claude and saves output
   ============================================ */

/**
 * Generate website using Claude AI
 * @route  POST /api/website/generate
 * @access Private
 */
exports.generateSite = async (req, res) => {
  try {
    const { wizardData } = req.body;

    if (!wizardData || !wizardData.businessName) {
      return res.status(400).json({
        success: false,
        message: 'Business name is required to generate a website.'
      });
    }

    // Find or create website record
    let website = await Website.findOne({ userId: req.user._id });

    if (!website) {
      // First time — create the record
      const slug = wizardData.customSlug
        ? wizardData.customSlug.toLowerCase().trim().replace(/\s+/g, '-')
        : req.user.business.slug;

      // Make sure slug is unique
      const slugTaken = await Website.findOne({ slug });
      if (slugTaken) {
        return res.status(400).json({
          success: false,
          message: 'That URL is already taken. Please choose a different one.'
        });
      }

      website = new Website({
        userId: req.user._id,
        slug,
        wizardData
      });
    } else {
      // Update wizard data
      website.wizardData = wizardData;
    }

    // Check daily limit
    if (!website.canGenerate()) {
      const limit = parseInt(process.env.WEBSITE_DAILY_LIMIT) || 10;
      return res.status(429).json({
        success: false,
        message: `You have reached your daily limit of ${limit} generations. Try again tomorrow.`
      });
    }

    // Call Claude API
    const { html, css, js } = await generateWebsite(wizardData);

    // Save generated code
    website.generatedHTML = html;
    website.generatedCSS  = css;
    website.generatedJS   = js;

    // Increment counters
    website.incrementGenerations();

    await website.save();

    return res.status(200).json({
      success: true,
      message: 'Website generated successfully.',
      website: {
        _id:            website._id,
        slug:           website.slug,
        status:         website.status,
        hasGenerated:   true,
        dailyRemaining: getRemainingGenerations(website),
        lastGeneratedAt: website.lastGeneratedAt
      }
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to generate website. Please try again.'
    });
  }
};

/* ============================================
   SAVE WIZARD DATA
   Saves form data without generating
   So user can come back and continue
   ============================================ */

/**
 * Save wizard data without generating
 * @route  POST /api/website/save
 * @access Private
 */
exports.saveWizardData = async (req, res) => {
  try {
    const { wizardData } = req.body;

    if (!wizardData) {
      return res.status(400).json({
        success: false,
        message: 'No data to save.'
      });
    }

    let website = await Website.findOne({ userId: req.user._id });

    if (!website) {
      const slug = wizardData.customSlug
        ? wizardData.customSlug.toLowerCase().trim().replace(/\s+/g, '-')
        : req.user.business.slug;

      website = new Website({
        userId: req.user._id,
        slug,
        wizardData
      });
    } else {
      website.wizardData = wizardData;
    }

    await website.save();

    return res.status(200).json({
      success: true,
      message: 'Progress saved.',
      websiteId: website._id,
      slug: website.slug
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   PUBLISH / UNPUBLISH
   Toggles the website live status
   ============================================ */

/**
 * Publish or unpublish the website
 * @route  PATCH /api/website/publish
 * @access Private
 */
exports.togglePublish = async (req, res) => {
  try {
    const website = await Website.findOne({ userId: req.user._id });

    if (!website) {
      return res.status(404).json({
        success: false,
        message: 'No website found. Generate one first.'
      });
    }

    if (!website.generatedHTML) {
      return res.status(400).json({
        success: false,
        message: 'Generate your website before publishing.'
      });
    }

    // Toggle status
    const newStatus = website.status === 'published' ? 'unpublished' : 'published';
    website.status  = newStatus;

    await website.save();

    const siteUrl  = process.env.SITE_URL || '';
    const liveUrl  = `${siteUrl}/biz/${website.slug}`;

    return res.status(200).json({
      success: true,
      message: newStatus === 'published'
        ? `Your website is now live at /biz/${website.slug}`
        : 'Your website has been unpublished.',
      status:  newStatus,
      liveUrl: newStatus === 'published' ? liveUrl : null
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   UPDATE SLUG
   Lets user change their public URL
   ============================================ */

/**
 * Update website slug
 * @route  PATCH /api/website/slug
 * @access Private
 */
exports.updateSlug = async (req, res) => {
  try {
    const { slug } = req.body;

    if (!slug) {
      return res.status(400).json({
        success: false,
        message: 'Slug is required.'
      });
    }

    // Sanitize slug
    const cleanSlug = slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-');

    if (cleanSlug.length < 3) {
      return res.status(400).json({
        success: false,
        message: 'URL must be at least 3 characters.'
      });
    }

    // Check uniqueness
    const taken = await Website.findOne({
      slug:   cleanSlug,
      userId: { $ne: req.user._id }
    });

    if (taken) {
      return res.status(400).json({
        success: false,
        message: 'That URL is already taken. Try another one.'
      });
    }

    const website = await Website.findOneAndUpdate(
      { userId: req.user._id },
      { slug: cleanSlug },
      { new: true }
    );

    if (!website) {
      return res.status(404).json({
        success: false,
        message: 'No website found.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'URL updated successfully.',
      slug:    cleanSlug
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   CONTACT FORM SUBMISSION
   Public route — no auth required
   Records the lead and emails the business
   ============================================ */

/**
 * Handle contact form submission from public site
 * @route  POST /api/website/contact/:slug
 * @access Public
 */
exports.submitContact = async (req, res) => {
  try {
    const { slug } = req.params;
    const { name, email, phone, message } = req.body;

    // Basic validation
    if (!name || !email || !message) {
      return res.status(400).json({
        success: false,
        message: 'Name, email and message are required.'
      });
    }

    // Find the website
    const website = await Website.findOne({ slug, status: 'published' });

    if (!website) {
      return res.status(404).json({
        success: false,
        message: 'Website not found.'
      });
    }

    // Get the business owner's email
    const owner = await User.findById(website.userId).select('email business.name firstName');

    // Save lead to database
    website.leads.push({
      name,
      email,
      phone:   phone || '',
      message,
      read:    false
    });

    website.analytics.totalLeads += 1;
    await website.save();

    // Send email notification to business owner
    if (owner && process.env.MAIL_USER) {
      try {
        await transporter.sendMail({
          from:    `"${website.wizardData.businessName}" <${process.env.MAIL_USER}>`,
          to:      owner.email,
          subject: `New contact from your website — ${name}`,
          html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
              <h2>New Contact Form Submission</h2>
              <p>Someone contacted you through your website.</p>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px; font-weight: bold;">Name:</td>
                  <td style="padding: 8px;">${name}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                  <td style="padding: 8px; font-weight: bold;">Email:</td>
                  <td style="padding: 8px;"><a href="mailto:${email}">${email}</a></td>
                </tr>
                <tr>
                  <td style="padding: 8px; font-weight: bold;">Phone:</td>
                  <td style="padding: 8px;">${phone || 'Not provided'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                  <td style="padding: 8px; font-weight: bold;">Message:</td>
                  <td style="padding: 8px;">${message}</td>
                </tr>
              </table>
              <p style="margin-top: 24px; color: #666;">
                This message was sent through your business website.
              </p>
            </div>
          `
        });
      } catch (mailError) {
        // Email failed — log it but don't fail the request
        console.error('Email notification failed:', mailError.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Message sent successfully. We will get back to you soon.'
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   GET LEADS
   Returns contact form submissions
   ============================================ */

/**
 * Get all leads for the user's website
 * @route  GET /api/website/leads
 * @access Private
 */
exports.getLeads = async (req, res) => {
  try {
    const website = await Website.findOne({ userId: req.user._id });

    if (!website) {
      return res.status(200).json({
        success: true,
        leads: []
      });
    }

    // Sort newest first
    const leads = [...website.leads].sort(
      (a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)
    );

    return res.status(200).json({
      success: true,
      leads,
      totalLeads: website.analytics.totalLeads
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   MARK LEAD AS READ
   ============================================ */

/**
 * Mark a lead as read
 * @route  PATCH /api/website/leads/:id/read
 * @access Private
 */
exports.markLeadRead = async (req, res) => {
  try {
    const website = await Website.findOne({ userId: req.user._id });

    if (!website) {
      return res.status(404).json({
        success: false,
        message: 'Website not found.'
      });
    }

    const lead = website.leads.id(req.params.id);

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found.'
      });
    }

    lead.read = true;
    await website.save();

    return res.status(200).json({
      success: true,
      message: 'Lead marked as read.'
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   GET ANALYTICS
   Returns page view stats
   ============================================ */

/**
 * Get website analytics
 * @route  GET /api/website/analytics
 * @access Private
 */
exports.getAnalytics = async (req, res) => {
  try {
    const website = await Website.findOne({ userId: req.user._id });

    if (!website) {
      return res.status(200).json({
        success: true,
        analytics: null
      });
    }

    return res.status(200).json({
      success: true,
      analytics: {
        pageViews:    website.analytics.pageViews,
        totalLeads:   website.analytics.totalLeads,
        dailyViews:   website.analytics.dailyViews.slice(-30),
        lastViewedAt: website.analytics.lastViewedAt
      }
    });

  } catch (error) {
    await logError(error, req);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
};

/* ============================================
   RECORD PAGE VIEW
   Called when public site is visited
   Internal — not exposed as API route
   ============================================ */

/**
 * Record a page view for a published website
 * @param {string} slug
 */
async function recordPageView(slug) {
  try {
    const website = await Website.findOne({ slug });
    if (!website) return;

    website.recordView();
    await website.save();
  } catch (error) {
    console.error('Analytics recording failed:', error.message);
  }
}

/* ============================================
   HELPERS
   ============================================ */

/**
 * Get remaining generations for today
 * @param {Object} website
 * @returns {number}
 */
function getRemainingGenerations(website) {
  const today = new Date().toISOString().split('T')[0];
  const limit = parseInt(process.env.WEBSITE_DAILY_LIMIT) || 10;

  if (website.dailyGenerations.date !== today) {
    return limit;
  }

  return Math.max(0, limit - website.dailyGenerations.count);
}

/* ============================================
   EXPORTS
   ============================================ */

exports.recordPageView = recordPageView;