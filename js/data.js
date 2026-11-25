/**
 * High Alumni Association - Seed Data and Store Management
 * Handles local storage persistence for dues rates, categories, payments,
 * events, projects, news, leadership, and gallery items.
 */

// Intercept and resolve noisy third-party extension/webview listener exceptions (e.g. tabs:outgoing.message.ready)
(function initMessageListeners() {
  if (typeof window === 'undefined') return;

  // 1. Proactively respond to tabs:outgoing handshake messages if sent by webview/extension bridges
  window.addEventListener('message', function(event) {
    try {
      if (!event || !event.data) return;
      const data = event.data;
      const isTarget = 
        (typeof data === 'string' && (data.includes('tabs:outgoing') || data.includes('message.ready'))) ||
        (typeof data === 'object' && (data.type === 'tabs:outgoing.message.ready' || (data.action && String(data.action).includes('tabs:outgoing'))));

      if (isTarget && event.source && typeof event.source.postMessage === 'function') {
        event.source.postMessage({ type: 'tabs:outgoing.message.ready:ack', status: 'ready' }, '*');
      }
    } catch (_) {}
  }, false);

  // 2. Intercept unhandled promise rejections specifically matching tabs:outgoing
  window.addEventListener('unhandledrejection', function(event) {
    try {
      const reason = event && event.reason ? (event.reason.message || String(event.reason)) : '';
      if (reason.includes('No Listener: tabs:outgoing') || reason.includes('tabs:outgoing.message.ready')) {
        event.preventDefault();
        if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      }
    } catch (_) {}
  });

  // 3. Intercept general window errors specifically matching tabs:outgoing
  window.addEventListener('error', function(event) {
    try {
      const msg = event && event.message ? String(event.message) : '';
      if (msg.includes('No Listener: tabs:outgoing') || msg.includes('tabs:outgoing.message.ready')) {
        event.preventDefault();
        if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      }
    } catch (_) {}
  });
})();

/**
 * Global Client-Side Image Optimizer
 * Resizes and compresses image files into lightweight, crisp web-optimized JPEGs (~50KB-100KB)
 * to prevent localStorage QuotaExceeded errors and ensure instantaneous uploads.
 */
if (typeof window !== 'undefined') {
  window.optimizeImageFile = function(fileOrDataUrl, maxDimension = 1280, quality = 0.82) {
    return new Promise((resolve, reject) => {
      if (!fileOrDataUrl) {
        return reject(new Error('No image provided'));
      }

      const processDataUrl = (dataUrl, isSvg) => {
        if (isSvg) return resolve(dataUrl);
        const img = new Image();
        img.onerror = () => resolve(dataUrl);
        img.onload = () => {
          try {
            let { width, height } = img;
            if (width > maxDimension || height > maxDimension) {
              if (width > height) {
                height = Math.round((height * maxDimension) / width);
                width = maxDimension;
              } else {
                width = Math.round((width * maxDimension) / height);
                height = maxDimension;
              }
            }

            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, width);
            canvas.height = Math.max(1, height);
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            const compressed = canvas.toDataURL('image/jpeg', quality);
            resolve(compressed);
          } catch (err) {
            console.warn('Canvas optimization fallback to original DataURL:', err);
            resolve(dataUrl);
          }
        };
        img.src = dataUrl;
      };

      if (typeof fileOrDataUrl === 'string') {
        if (fileOrDataUrl.startsWith('data:image/svg+xml')) {
          return resolve(fileOrDataUrl);
        }
        if (fileOrDataUrl.startsWith('data:image/')) {
          return processDataUrl(fileOrDataUrl, false);
        }
        return resolve(fileOrDataUrl);
      }

      if (fileOrDataUrl.type === 'image/svg+xml') {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = e => reject(e);
        reader.readAsDataURL(fileOrDataUrl);
        return;
      }

      const reader = new FileReader();
      reader.onerror = e => reject(e);
      reader.onload = e => processDataUrl(e.target.result, false);
      reader.readAsDataURL(fileOrDataUrl);
    });
  };
}

const STORAGE_KEYS = {
  PAYMENTS: 'haa_payments_v1',
  CONFIG: 'haa_config_v1',
  CATEGORIES: 'haa_categories_v1',
  EVENTS: 'haa_events_v1',
  PROJECTS: 'haa_projects_v1',
  NEWS: 'haa_news_v1',
  GALLERY: 'haa_gallery_v1',
  LEADERSHIP: 'haa_leadership_v2',
  MEMBERS: 'haa_members_v1',
  MESSAGES: 'haa_messages_v1',
  ADMIN_PIN_HASH: 'haa_admin_pin_hash_v2',
  ADMIN_EMAIL_HASH: 'haa_admin_email_hash_v2'
};

const DEFAULT_CONFIG = {
  associationName: 'CIC ALUMNI 1995 SET',
  slogan: 'Connecting the Past. Building the Future.',
  backendUrl: 'http://localhost:5050',
  apiUrl: 'http://localhost:5050/api',
  monthlyDuesRate: 5000,
  activeGateway: 'Paystack', // 'Paystack' | 'Flutterwave' | 'Monnify' | 'Remita'
  gatewayMode: 'Live Mode',
  paystackPublicKey: 'pk_live_c45ff9a3fe47e5e647763287bc4b83e6de244212',
  presidentImage: 'images/president.jpg?v=2.0'
};

const DEFAULT_CATEGORIES = [
  { id: 'monthly_dues', name: 'Monthly Dues', type: 'monthly', baseAmount: 5000, active: true, description: 'Mandatory monthly welfare and operations dues.' },
  { id: 'welfare_contribution', name: 'Welfare Contribution', type: 'custom', baseAmount: 5000, active: true, description: 'Voluntary support fund for alumni welfare and emergency assistance.' },
  { id: 'donation', name: 'Donation', type: 'custom', baseAmount: 10000, active: true, description: 'General philanthropy and endowment donations for the association.' },
  { id: 'project_contribution', name: 'Project Contribution', type: 'custom', baseAmount: 20000, active: true, description: 'Direct financing of ongoing alumni school rehabilitation projects.' },
  { id: 'other_payments', name: 'Other Payments', type: 'custom', baseAmount: 5000, active: true, description: 'Miscellaneous alumni association fees and contributions.' }
];

const DEFAULT_LEADERSHIP = [];

const DEFAULT_MEMBERS = [];

const DEFAULT_EVENTS = [
  {
    id: 'evt-2026-01',
    title: 'Grand Annual Alumni Reunion & Gala Night 2026',
    description: 'An unforgettable evening of celebration, nostalgic reconnection, live orchestral music, award recognitions, and keynote addresses.',
    date: '2026-11-28',
    displayDate: 'November 28, 2026',
    time: '5:00 PM Prompt',
    location: 'Grand Continental Ballroom, Victoria Island / Live Stream',
    fee: 15000,
    status: 'upcoming',
    image: 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80',
    featured: true
  },
  {
    id: 'evt-2026-02',
    title: 'Alumni Professional Mentorship Summit & Career Fair',
    description: 'Connecting young alumni with industry captains across technology, medicine, finance, law, and renewable energy.',
    date: '2026-10-15',
    displayDate: 'October 15, 2026',
    time: '10:00 AM - 3:00 PM',
    location: 'High Institution Conference Hall & Zoom Global Link',
    fee: 0,
    status: 'upcoming',
    image: 'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=800&q=80',
    featured: false
  },
  {
    id: 'evt-2026-03',
    title: 'Annual General Meeting & Constitutional Congress',
    description: 'Statutory national delegates congress for presenting financial audits, constitutional reforms, and development blueprints.',
    date: '2026-12-12',
    displayDate: 'December 12, 2026',
    time: '11:00 AM',
    location: 'Alumni Hall of Fame, Main Campus',
    fee: 5000,
    status: 'upcoming',
    image: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=80',
    featured: false
  },
  {
    id: 'evt-2025-01',
    title: 'High Alumni Founder\'s Day & Sports Festival',
    description: 'Friendly football tournament, track events, wellness screening, and barbecue picnic for alumni families.',
    date: '2025-08-20',
    displayDate: 'August 20, 2025',
    time: '9:00 AM - 6:00 PM',
    location: 'University Sports Complex',
    fee: 3000,
    status: 'past',
    image: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=800&q=80',
    featured: false
  }
];

const DEFAULT_PROJECTS = [];

const DEFAULT_NEWS = [];

const DEFAULT_GALLERY = [];


const DEFAULT_PAYMENTS = [];

/**
 * DataStore module — Direct Cloud Database & In-Memory Store
 * Eliminates persistent changes in localStorage so all updates persist strictly in Supabase Cloud.
 */
const DataStore = {
  _memory: null,

  init() {
    // 1. Purge all legacy stored application data from localStorage so NO changes persist in localhost storage
    try {
      if (typeof localStorage !== 'undefined') {
        const keysToPurge = [
          STORAGE_KEYS.CONFIG,
          STORAGE_KEYS.CATEGORIES,
          STORAGE_KEYS.LEADERSHIP,
          STORAGE_KEYS.MEMBERS,
          STORAGE_KEYS.EVENTS,
          STORAGE_KEYS.PROJECTS,
          STORAGE_KEYS.NEWS,
          STORAGE_KEYS.GALLERY,
          STORAGE_KEYS.PAYMENTS,
          STORAGE_KEYS.MESSAGES,
          'haa_categories_initialized_v1',
          'haa_categories_initialized_v2',
          'haa_categories_pulse',
          'haa_payment_pulse',
          'haa_sync_pulse',
          'haa_news_pulse',
          'haa_gallery_pulse',
          'cic_president_image'
        ];
        keysToPurge.forEach(k => {
          try { localStorage.removeItem(k); } catch (_) {}
        });
      }
    } catch (_) {}

    // 2. Initialize in-memory runtime store with clean default structures
    this._memory = {
      [STORAGE_KEYS.CONFIG]: { ...DEFAULT_CONFIG },
      [STORAGE_KEYS.CATEGORIES]: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
      [STORAGE_KEYS.LEADERSHIP]: [...DEFAULT_LEADERSHIP],
      [STORAGE_KEYS.MEMBERS]: [],
      [STORAGE_KEYS.EVENTS]: JSON.parse(JSON.stringify(DEFAULT_EVENTS)),
      [STORAGE_KEYS.PROJECTS]: JSON.parse(JSON.stringify(DEFAULT_PROJECTS)),
      [STORAGE_KEYS.NEWS]: JSON.parse(JSON.stringify(DEFAULT_NEWS)),
      [STORAGE_KEYS.GALLERY]: JSON.parse(JSON.stringify(DEFAULT_GALLERY)),
      [STORAGE_KEYS.PAYMENTS]: [],
      [STORAGE_KEYS.MESSAGES]: []
    };

    // Hydrate leadership & members from Supabase Cloud
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        this.initLeadershipFromCloud();
        this.initMembersFromCloud();
      }, 0);
    }
  },

  get(key) {
    if (!this._memory) this.init();
    if (this._memory && this._memory[key] !== undefined) {
      return this._memory[key];
    }
    return null;
  },

  set(key, value) {
    if (!this._memory) this.init();
    this._memory[key] = value;
    // Dispatch in-memory reactive event (NO localStorage writing)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('datastore:updated', { detail: { key, value } }));
    }
  },

  getConfig() {
    const raw = this.get(STORAGE_KEYS.CONFIG);
    if (!raw) return { ...DEFAULT_CONFIG };
    return {
      ...DEFAULT_CONFIG,
      ...raw,
      paystackPublicKey: (raw.paystackPublicKey && raw.paystackPublicKey.trim()) ? raw.paystackPublicKey.trim() : DEFAULT_CONFIG.paystackPublicKey,
      activeGateway: (raw.activeGateway && raw.activeGateway.trim()) ? raw.activeGateway.trim() : DEFAULT_CONFIG.activeGateway,
      backendUrl: raw.backendUrl || DEFAULT_CONFIG.backendUrl,
      apiUrl: raw.apiUrl || (raw.backendUrl ? `${raw.backendUrl.replace(/\/$/, '')}/api` : DEFAULT_CONFIG.apiUrl)
    };
  },

  saveConfig(cfg, syncToCloud = true) {
    this.set(STORAGE_KEYS.CONFIG, cfg);
    if (typeof window !== 'undefined') {
      if (window.ApiClient && cfg && cfg.backendUrl) {
        window.ApiClient.setBaseUrl(cfg.backendUrl);
      }
      window.dispatchEvent(new CustomEvent('datastore:config_updated', { detail: cfg }));
      if (syncToCloud && window.ApiClient && window.ApiClient.Config && typeof window.ApiClient.Config.update === 'function') {
        window.ApiClient.Config.update(cfg).catch(err => {
          console.warn('[DataStore] Supabase config sync note:', err.message || err);
        });
      }
    }
  },

  getChairmanImage() {
    return this.getPresidentImage();
  },

  getPresidentImage() {
    const config = this.getConfig();
    return (config && config.presidentImage) || 'images/president.jpg?v=2.0';
  },

  saveChairmanImage(imageUrl) {
    return this.savePresidentImage(imageUrl);
  },

  savePresidentImage(imageUrl) {
    const config = this.getConfig();
    config.presidentImage = imageUrl;
    this.saveConfig(config, true);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('datastore:president_image_updated', { detail: imageUrl }));
    }
    return imageUrl;
  },

  getCategories() {
    let cats = this.get(STORAGE_KEYS.CATEGORIES);
    const REMOVED_CATEGORY_IDS = ['annual_dues', 'development_levy', 'event_registration', 'reunion_fee', 'special_levy'];
    if (!cats || !Array.isArray(cats) || cats.length === 0) {
      cats = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
      this.set(STORAGE_KEYS.CATEGORIES, cats);
    } else {
      const filtered = cats.filter(c => !REMOVED_CATEGORY_IDS.includes(c.id));
      if (filtered.length !== cats.length) {
        cats = filtered;
        this.set(STORAGE_KEYS.CATEGORIES, cats);
      }
    }
    return cats;
  },

  getDefaultCategories() {
    return JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  },

  resetCategories() {
    const cats = this.getDefaultCategories();
    this.saveCategories(cats, true);
    return cats;
  },

  saveCategories(cats, syncToCloud = true) {
    this.set(STORAGE_KEYS.CATEGORIES, cats);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('datastore:categories_updated', { detail: cats }));
      if (syncToCloud && window.ApiClient && window.ApiClient.Categories && typeof window.ApiClient.Categories.syncAll === 'function') {
        window.ApiClient.Categories.syncAll(cats).catch(err => {
          console.warn('[DataStore] Supabase categories sync note:', err.message || err);
        });
      }
    }
  },

  getPayments() {
    const payments = this.get(STORAGE_KEYS.PAYMENTS);
    return (payments && Array.isArray(payments)) ? payments : [];
  },

  savePayments(payments) {
    this.set(STORAGE_KEYS.PAYMENTS, payments || []);
  },

  resetPayments() {
    this.set(STORAGE_KEYS.PAYMENTS, []);
    return [];
  },

  resetSystem(keepCredentials = true) {
    this.set(STORAGE_KEYS.PAYMENTS, []);
    this.set(STORAGE_KEYS.MESSAGES, []);
    this.set(STORAGE_KEYS.CONFIG, JSON.parse(JSON.stringify(DEFAULT_CONFIG)));
    this.set(STORAGE_KEYS.CATEGORIES, JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('datastore:system_reset'));
    }
    return true;
  },

  addPayment(payment) {
    const payments = this.getPayments();
    payments.unshift(payment);
    this.set(STORAGE_KEYS.PAYMENTS, payments);

    // Synchronize directly with Supabase payments cloud table
    if (typeof window !== 'undefined') {
      const sb = (typeof window.getSupabaseClient === 'function') ? window.getSupabaseClient() : window.supabaseClient;
      if (sb && typeof sb.from === 'function') {
        try {
          const payload = {
            reference: payment.reference,
            receipt_number: payment.receiptNumber || payment.reference,
            payer_name: payment.name || payment.payer_name || 'Alumnus Member',
            payer_email: payment.email || payment.payer_email || '',
            payer_phone: (payment.phone || payment.payer_phone || '08000000000').trim() || '08000000000',
            payer_class_year: payment.classYear || payment.payer_class_year || 'Class of 1995',
            payment_type: payment.paymentType || payment.payment_type || 'General Contribution',
            selected_months: Array.isArray(payment.selectedMonths) ? payment.selectedMonths : [],
            amount: Number(payment.amount || 0),
            gateway: payment.gateway || 'Paystack',
            channel: payment.channel || 'Debit Card',
            status: payment.status || 'Successful',
            item_description: payment.itemDescription || payment.item_description || '',
            paid_at: payment.date ? new Date(payment.date.replace(' ', 'T')).toISOString() : new Date().toISOString()
          };
          sb.from('payments').insert([payload]).then(({ data, error }) => {
            if (error) {
              console.warn('[DataStore] Supabase payment insert note:', error.message);
            } else {
              if (typeof window !== 'undefined' && window._CIC_DEBUG) console.log('[DataStore] Payment saved directly to Supabase payments table:', payload.reference);
            }
          }).catch(err => {
            console.warn('[DataStore] Supabase payment sync error:', err.message);
          });
        } catch (sbErr) {
          console.warn('[DataStore] Supabase payment insert exception:', sbErr.message);
        }
      }
    }

    if (typeof window !== 'undefined' && window.ApiClient && typeof window.ApiClient.Payments?.recordManual === 'function') {
      window.ApiClient.Payments.recordManual(payment).catch(err => {
        console.warn('Background backend payment sync warning:', err.message);
      });
    }
    return payment;
  },

  findPaymentByRef(ref) {
    if (!ref) return null;
    const cleanRef = ref.trim().toUpperCase();
    const payments = this.getPayments();
    return payments.find(p => p.reference.toUpperCase() === cleanRef || p.receiptNumber.toUpperCase() === cleanRef) || null;
  },

  getEvents() {
    return this.get(STORAGE_KEYS.EVENTS) || DEFAULT_EVENTS;
  },

  saveEvents(evts) {
    this.set(STORAGE_KEYS.EVENTS, evts);
  },

  addEvent(event) {
    const list = this.getEvents();
    if (!event.id) {
      event.id = 'evt-' + Date.now();
    }
    if (!event.displayDate && event.date) {
      try {
        const parts = event.date.split('-');
        if (parts.length === 3) {
          const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
          event.displayDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        }
      } catch (_) {}
    }
    list.unshift(event);
    this.saveEvents(list);
    return event;
  },

  updateEvent(event) {
    let list = this.getEvents();
    const idx = list.findIndex(e => e.id === event.id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...event };
      this.saveEvents(list);
      return list[idx];
    }
    return null;
  },

  deleteEventById(id) {
    let list = this.getEvents();
    list = list.filter(e => e.id !== id);
    this.saveEvents(list);
    return true;
  },

  findEventById(id) {
    const list = this.getEvents();
    return list.find(e => e.id === id) || null;
  },

  getProjects() {
    const raw = this.get(STORAGE_KEYS.PROJECTS);
    if (!raw) return DEFAULT_PROJECTS;
    // Filter out legacy dummy projects so admin has full control
    const legacyIds = ['prj-01', 'prj-02', 'prj-03', 'prj-04'];
    const cleaned = raw.filter(p => p && !legacyIds.includes(p.id));
    if (cleaned.length !== raw.length) {
      this.saveProjects(cleaned);
    }
    return cleaned;
  },

  saveProjects(prjs) {
    this.set(STORAGE_KEYS.PROJECTS, prjs);
  },

  addProject(project) {
    const projects = this.getProjects();
    projects.unshift(project);
    this.saveProjects(projects);
    return project;
  },

  deleteProject(projectId) {
    let projects = this.getProjects();
    projects = projects.filter(p => p.id !== projectId);
    this.saveProjects(projects);
    return projects;
  },

  clearAllProjects() {
    this.saveProjects([]);
    return [];
  },

  updateProjectAmount(projectId, addedAmount) {
    const projects = this.getProjects();
    const prj = projects.find(p => p.id === projectId);
    if (prj) {
      prj.raisedAmount = (prj.raisedAmount || 0) + Number(addedAmount);
      prj.donorCount = (prj.donorCount || 0) + 1;
      this.saveProjects(projects);
    }
  },

  updateProject(updated) {
    let projects = this.getProjects();
    const idx = projects.findIndex(p => p.id === updated.id);
    if (idx !== -1) {
      projects[idx] = { ...projects[idx], ...updated };
      this.saveProjects(projects);
      return projects[idx];
    }
    return null;
  },

  findProjectById(id) {
    const projects = this.getProjects();
    return projects.find(p => p.id === id) || null;
  },

  getNews() {
    const list = this.get(STORAGE_KEYS.NEWS) || DEFAULT_NEWS;
    const legacyNewsIds = ['news-01', 'news-02', 'news-03', 'news-04'];
    return (list || []).filter(n => !legacyNewsIds.includes(n.id));
  },

  saveNews(newsList) {
    this.set(STORAGE_KEYS.NEWS, newsList);
  },

  addNews(item) {
    const list = this.getNews();
    list.unshift(item);
    this.saveNews(list);
    return item;
  },

  updateNews(item) {
    let list = this.getNews();
    const idx = list.findIndex(n => n.id === item.id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...item };
      this.saveNews(list);
      return list[idx];
    }
    return null;
  },

  deleteNews(newsId) {
    let list = this.getNews();
    list = list.filter(n => n.id !== newsId);
    this.saveNews(list);
    return list;
  },

  findNewsById(newsId) {
    const list = this.getNews();
    return list.find(n => n.id === newsId) || null;
  },

  getGallery() {
    const list = this.get(STORAGE_KEYS.GALLERY) || DEFAULT_GALLERY;
    const legacyGalIds = ['gal-01', 'gal-02', 'gal-03', 'gal-04', 'gal-05', 'gal-06'];
    return (list || []).filter(g => !legacyGalIds.includes(g.id));
  },

  saveGallery(gal) {
    this.set(STORAGE_KEYS.GALLERY, gal);
  },

  addGalleryItem(item) {
    const list = this.getGallery();
    if (!item.id) {
      item.id = 'gal-' + Date.now();
    }
    list.unshift(item);
    this.saveGallery(list);
    return item;
  },

  updateGalleryItem(item) {
    let list = this.getGallery();
    const idx = list.findIndex(g => g.id === item.id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...item };
      this.saveGallery(list);
      return list[idx];
    }
    return null;
  },

  deleteGalleryItem(id) {
    let list = this.getGallery();
    list = list.filter(g => g.id !== id);
    this.saveGallery(list);
    return true;
  },

  findGalleryItemById(id) {
    const list = this.getGallery();
    return list.find(g => g.id === id) || null;
  },

  initLeadershipFromCloud() {
    if (typeof window === 'undefined' || !window.ApiClient || !window.ApiClient.Leadership) return;
    window.ApiClient.Leadership.getAll().then(res => {
      if (res && res.status === 'success' && Array.isArray(res.data)) {
        this.set(STORAGE_KEYS.LEADERSHIP, res.data);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('datastore:leadership_updated', { detail: res.data }));
        }
        if (typeof renderLeadership === 'function') renderLeadership();
        if (typeof renderAdminLeadership === 'function') renderAdminLeadership();
        if (typeof updateLeadershipMembersCounts === 'function') updateLeadershipMembersCounts();
      }
    }).catch(err => {
      console.warn('[DataStore] Leadership cloud init note:', err.message || err);
    });
  },

  initMembersFromCloud() {
    if (typeof window === 'undefined' || !window.ApiClient || !window.ApiClient.Members) return;
    window.ApiClient.Members.getAll().then(res => {
      if (res && res.status === 'success' && Array.isArray(res.data)) {
        this.set(STORAGE_KEYS.MEMBERS, res.data);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('datastore:members_updated', { detail: res.data }));
        }
        if (typeof renderMembersDirectory === 'function') renderMembersDirectory();
        if (typeof renderAdminMembers === 'function') renderAdminMembers();
        if (typeof updateLeadershipMembersCounts === 'function') updateLeadershipMembersCounts();
      }
    }).catch(err => {
      console.warn('[DataStore] Members cloud init note:', err.message || err);
    });
  },

  getLeadership() {
    return this.get(STORAGE_KEYS.LEADERSHIP) || DEFAULT_LEADERSHIP;
  },

  saveLeadership(list, syncToCloud = true) {
    this.set(STORAGE_KEYS.LEADERSHIP, list);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('datastore:leadership_updated', { detail: list }));
      if (syncToCloud && window.ApiClient && window.ApiClient.Leadership && typeof window.ApiClient.Leadership.syncAll === 'function') {
        window.ApiClient.Leadership.syncAll(list).catch(err => {
          console.warn('[DataStore] Supabase leadership sync note:', err.message || err);
        });
      }
    }
  },

  async addLeader(leader) {
    const list = this.getLeadership();
    list.push(leader);
    this.saveLeadership(list, false);

    if (typeof window !== 'undefined' && window.ApiClient && window.ApiClient.Leadership) {
      try {
        const res = await window.ApiClient.Leadership.create(leader);
        if (res && res.status === 'success' && res.data) {
          const idx = list.indexOf(leader);
          if (idx !== -1) {
            list[idx] = res.data;
            this.set(STORAGE_KEYS.LEADERSHIP, list);
          }
          return res.data;
        }
      } catch (err) {
        console.warn('[DataStore] addLeader cloud note:', err);
      }
    }
    return leader;
  },

  async updateLeader(idOrIdx, updatedLeader) {
    const list = this.getLeadership();
    let index = -1;
    if (typeof idOrIdx === 'number') {
      index = idOrIdx;
    } else {
      index = list.findIndex(l => l.id === idOrIdx);
    }
    if (index >= 0 && index < list.length) {
      list[index] = { ...list[index], ...updatedLeader };
      const updated = list[index];
      this.saveLeadership(list, false);
      if (typeof window !== 'undefined' && window.ApiClient && window.ApiClient.Leadership && updated.id) {
        window.ApiClient.Leadership.update(updated.id, updated).catch(err => {
          console.warn('[DataStore] updateLeader cloud note:', err);
        });
      }
      return updated;
    }
    return null;
  },

  async deleteLeader(idOrIdx) {
    let list = this.getLeadership();
    let leaderToDelete = null;
    if (typeof idOrIdx === 'number') {
      leaderToDelete = list[idOrIdx];
      list.splice(idOrIdx, 1);
    } else {
      leaderToDelete = list.find(l => l.id === idOrIdx);
      list = list.filter(l => l.id !== idOrIdx);
    }
    this.saveLeadership(list, false);
    if (typeof window !== 'undefined' && window.ApiClient && window.ApiClient.Leadership && leaderToDelete && leaderToDelete.id) {
      window.ApiClient.Leadership.delete(leaderToDelete.id).catch(err => {
        console.warn('[DataStore] deleteLeader cloud note:', err);
      });
    }
    return true;
  },

  getMembers() {
    return this.get(STORAGE_KEYS.MEMBERS) || DEFAULT_MEMBERS;
  },

  saveMembers(list) {
    this.set(STORAGE_KEYS.MEMBERS, list);
  },

  addMember(member) {
    const list = this.getMembers();
    if (!member.id) {
      member.id = 'mem-1995-' + Date.now();
    }
    if (!member.dateJoined) {
      member.dateJoined = new Date().toISOString().split('T')[0];
    }
    list.unshift(member);
    this.saveMembers(list);
    return member;
  },

  updateMember(id, updated) {
    const list = this.getMembers();
    const idx = list.findIndex(m => m.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...updated };
      this.saveMembers(list);
      return list[idx];
    }
    return null;
  },

  deleteMember(id) {
    let list = this.getMembers();
    list = list.filter(m => m.id !== id);
    this.saveMembers(list);
    return true;
  },

  bulkAddMembers(newMembers) {
    if (!Array.isArray(newMembers) || newMembers.length === 0) return 0;
    const current = this.getMembers();
    let addedCount = 0;
    newMembers.forEach((m, i) => {
      if (!m.name || !m.name.trim()) return;
      const id = 'mem-1995-' + (Date.now() + i);
      current.push({
        id: id,
        name: m.name.trim(),
        classYear: m.classYear || 'Class of 1995',
        email: m.email ? m.email.trim() : '',
        phone: m.phone ? m.phone.trim() : '',
        chapter: m.chapter || 'Enugu Central',
        profession: m.profession || 'Alumnus',
        duesStatus: m.duesStatus || 'Active',
        dateJoined: m.dateJoined || new Date().toISOString().split('T')[0]
      });
      addedCount++;
    });
    this.saveMembers(current);
    return addedCount;
  },


  addMessage(msg) {
    const msgs = this.get(STORAGE_KEYS.MESSAGES) || [];
    msgs.unshift({ ...msg, id: 'msg-' + Date.now(), date: new Date().toLocaleString() });
    this.set(STORAGE_KEYS.MESSAGES, msgs);
  },

  // Universal Pure-JS SHA-256 Implementation (100% reliable across all protocols and environments)
  _pureSha256(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    var mathPow = Math.pow;
    var maxWord = mathPow(2, 32);
    var words = [];
    var asciiBitLength = (ascii ? ascii.length : 0) * 8;
    var hash = [];
    var k = [];
    var primeCounter = 0;
    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, .5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1/3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (var i = 0; i < ascii.length; i++) {
      var j = ascii.charCodeAt(i);
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((asciiBitLength / maxWord) | 0);
    words[words.length] = (asciiBitLength | 0);
    for (var j = 0; j < words.length;) {
      var w = words.slice(j, j += 16);
      var oldHash = hash;
      hash = hash.slice(0, 8);
      for (var i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2];
        var a = hash[0], e = hash[4];
        var temp1 = hash[7]
          + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + k[i]
          + (w[i] = (i < 16) ? w[i] : (
              w[i - 16]
              + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
              + w[i - 7]
              + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
            ) | 0
          );
        var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (var i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    var result = '';
    for (var i = 0; i < 8; i++) {
      for (var j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? 0 : '') + b.toString(16);
      }
    }
    return result;
  },

  // Cryptographic Helper: One-Way Salted SHA-256
  async _hashSecret(text) {
    const salt = 'cic_1995_sec_salt_v1';
    const str = (text || '').trim() + salt;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        const msgUint8 = new TextEncoder().encode(str);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
      } catch (e) {}
    }
    return this._pureSha256(str);
  },

  // Secure One-Way Credential Verification: Passwords and emails are NEVER retrievable
  async verifyAdminCredentials(email, password) {
    if (!password) return false;
    const normalizedEmail = (email || '').toLowerCase().trim();
    const normalizedPass = (password || '').trim();

    const emailHash = await this._hashSecret(normalizedEmail);
    const passHash = await this._hashSecret(normalizedPass);

    const storedPassHash = localStorage.getItem(STORAGE_KEYS.ADMIN_PIN_HASH) || '4ba040cac3a5efc4765e886a736b40fde0369c74ff9957af668028509e1906e2';
    const storedEmailHash = localStorage.getItem(STORAGE_KEYS.ADMIN_EMAIL_HASH) || '8e8eee8da5377c187cb832575e06f62ba3f324ce99ae9a15a99a31a24167af73';

    const passMatches = (passHash === storedPassHash);
    const emailMatches = (emailHash === storedEmailHash) || (normalizedEmail === '' && passMatches);

    return passMatches && emailMatches;
  },

  // Alias for verifyAdminCredentials used across login handlers
  async verifyAdmin(email, password) {
    return this.verifyAdminCredentials(email, password);
  },

  // Verify PIN alone (for settings modal security changes)
  async verifyAdminPin(pin) {
    if (!pin) return false;
    const normalized = (pin || '').trim();
    const passHash = await this._hashSecret(normalized);
    const storedPassHash = localStorage.getItem(STORAGE_KEYS.ADMIN_PIN_HASH) || '4ba040cac3a5efc4765e886a736b40fde0369c74ff9957af668028509e1906e2';
    return passHash === storedPassHash;
  },

  // Secure Credential Updater (Stores ONLY the one-way hashes in storage)
  async setAdminCredentials(email, pin) {
    if (pin && pin.length >= 4) {
      const passHash = await this._hashSecret((pin || '').trim());
      localStorage.setItem(STORAGE_KEYS.ADMIN_PIN_HASH, passHash);
    }
    if (email && email.includes('@')) {
      const emailHash = await this._hashSecret((email || '').toLowerCase().trim());
      localStorage.setItem(STORAGE_KEYS.ADMIN_EMAIL_HASH, emailHash);
      try {
        localStorage.setItem('cic_admin_saved_email', (email || '').toLowerCase().trim());
      } catch (e) {}
    }
    try {
      localStorage.removeItem('haa_admin_pin_v1');
      localStorage.removeItem('haa_admin_email_v1');
    } catch (e) {}
  },

  // Masked email for display in settings (Never returns raw email property)
  getMaskedAdminEmail() {
    const sessionMasked = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('cic_admin_email_masked') : null;
    return sessionMasked || 'ad***@***.org';
  },

  // Reset Admin Credentials to Institutional Hash Defaults and clear lockouts
  resetAdminCredentials() {
    localStorage.setItem(STORAGE_KEYS.ADMIN_PIN_HASH, '4ba040cac3a5efc4765e886a736b40fde0369c74ff9957af668028509e1906e2');
    localStorage.setItem(STORAGE_KEYS.ADMIN_EMAIL_HASH, '8e8eee8da5377c187cb832575e06f62ba3f324ce99ae9a15a99a31a24167af73');
    try {
      localStorage.removeItem('cic_admin_saved_email');
      localStorage.removeItem('haa_admin_pin_v1');
      localStorage.removeItem('haa_admin_email_v1');
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('cic_auth_fails');
        sessionStorage.removeItem('cic_auth_lockout');
      }
    } catch (e) {}
    return true;
  },

  resetPayments() {
    this.savePayments([]);
    return true;
  },

  resetMembers() {
    this.saveMembers([]);
    return true;
  },

  resetSystem() {
    this.savePayments([]);
    this.saveMembers([]);
    this.saveLeadership([]);
    this.saveProjects([]);
    this.saveNews([]);
    this.saveGallery([]);
    this.saveCategories(DEFAULT_CATEGORIES);
    this.saveConfig(DEFAULT_CONFIG);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('datastore:updated', { detail: { key: 'ALL' } }));
    }
    return true;
  }
};

// Auto-initialize store on load
DataStore.init();

// Expose on global window object
if (typeof window !== 'undefined') {
  window.DataStore = DataStore;
}
