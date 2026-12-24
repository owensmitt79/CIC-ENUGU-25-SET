/**
 * CIC Enugu 1995 Alumni Association Portal
 * REST API Client & LocalStorage Sync Adapter
 * Connects the static frontend to the live Node.js Express backend.
 * 
 * Default Backend URL: http://localhost:5050
 * Default API Endpoint: http://localhost:5050/api
 */

(function (window) {
  'use strict';

  // Primary database and auth are powered directly by Supabase Cloud
  const LIVE_BACKEND_URL = '';
  const LIVE_API_BASE = '';

  // Determine API base URL (only set if explicitly configured by administrator)
  const determineInitialBaseUrl = function () {
    try {
      if (typeof localStorage !== 'undefined') {
        const customUrl = localStorage.getItem('cic_backend_url');
        if (customUrl && typeof customUrl === 'string' && customUrl.trim() && !/localhost|127\.0\.0\.1/i.test(customUrl)) {
          const trimmed = customUrl.trim().replace(/\/$/, '');
          return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
        }
      }
    } catch (_) {}
    return '';
  };

  const ApiClient = {
    backendUrl: LIVE_BACKEND_URL,
    baseUrl: determineInitialBaseUrl(),
    isOnline: false,
    lastPingCheck: 0,

    /**
     * Universal Supabase Client Singleton Getter
     */
    getSupabaseClient() {
      if (typeof window !== 'undefined' && window.supabaseClient && typeof window.supabaseClient.from === 'function') {
        return window.supabaseClient;
      }
      if (typeof window !== 'undefined' && typeof window.getSupabaseClient === 'function') {
        const client = window.getSupabaseClient();
        if (client && typeof client.from === 'function') return client;
      }
      if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
        try {
          window.supabaseClient = window.supabase.createClient('https://kyyoahufvlahubrkxgyo.supabase.co', 'sb_publishable_qAVO4TSs5DGJJnNMI_cn1A_TZ35Qb_J');
          return window.supabaseClient;
        } catch (_) {}
      }
      return null;
    },

    /**
     * Set custom API Base URL dynamically
     */
    setBaseUrl(url) {
      if (!url) return;
      const clean = String(url).trim().replace(/\/$/, '');
      this.baseUrl = clean.endsWith('/api') ? clean : `${clean}/api`;
      this.backendUrl = clean.replace(/\/api$/, '');
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('cic_backend_url', this.baseUrl);
        }
      } catch (_) {}
      if (typeof window !== 'undefined' && window._CIC_DEBUG) console.log(`[ApiClient] Base URL updated to: ${this.baseUrl}`);
    },

    /**
     * Check if Node.js backend is accessible with 15s timeout
     */
    async ping() {
      if (!this.baseUrl) {
        this.isOnline = false;
        return false;
      }
      const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;

      try {
        const res = await fetch(`${this.baseUrl}/`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller ? controller.signal : undefined
        });
        if (timer) clearTimeout(timer);
        const data = await res.json();
        this.isOnline = Boolean(data && data.status === 'online');
        this.lastPingCheck = Date.now();
      } catch (_) {
        if (timer) clearTimeout(timer);
        this.isOnline = false;
        this.lastPingCheck = Date.now();
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('apiclient:status', {
          detail: { isOnline: this.isOnline, backendUrl: this.backendUrl, baseUrl: this.baseUrl }
        }));
      }

      return this.isOnline;
    },

    /**
     * Standard Fetch Wrapper with HttpOnly cookie support & Bearer fallback
     */
    async request(endpoint, options = {}) {
      const url = endpoint.startsWith('http') ? endpoint : `${this.baseUrl}${endpoint}`;

      const headers = {
        Accept: 'application/json',
        ...(options.headers || {})
      };

      // Add Authorization header if client token exists in localStorage
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('cic_admin_token') : null;
      if (token && !headers.Authorization) {
        headers.Authorization = `Bearer ${token}`;
      }

      if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(options.body);
      }

      const fetchOptions = {
        credentials: 'include', // Passes HttpOnly JWT cookies across CORS
        ...options,
        headers
      };

      try {
        const response = await fetch(url, fetchOptions);
        const data = await response.json().catch(() => null);

        if (!response.ok) {
          const errMsg = (data && data.message) ? data.message : `Request failed with status ${response.status}`;
          throw new Error(errMsg);
        }

        return data;
      } catch (err) {
        console.warn(`[ApiClient] Request to ${endpoint} failed:`, err.message);
        throw err;
      }
    },

    // -------------------------------------------------------------
    // AUTHENTICATION
    // -------------------------------------------------------------
    Auth: {
      async login(email, password, pin) {
        const res = await ApiClient.request('/auth/login', {
          method: 'POST',
          body: { email, password, pin }
        });
        if (res?.user && typeof localStorage !== 'undefined') {
          localStorage.setItem('cic_admin_user', JSON.stringify(res.user));
          if (res.token) {
            localStorage.setItem('cic_admin_token', res.token);
          }
        }
        return res;
      },

      async logout() {
        try {
          await ApiClient.request('/auth/logout', { method: 'POST' });
        } catch (_) {}
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('cic_admin_token');
          localStorage.removeItem('cic_admin_user');
        }
        return true;
      },

      async getMe() {
        return ApiClient.request('/auth/me');
      },

      async updatePassword(currentPassword, newPassword) {
        return ApiClient.request('/auth/update-password', {
          method: 'POST',
          body: { currentPassword, newPassword }
        });
      },

      async updatePin(newPin) {
        return ApiClient.request('/auth/update-pin', {
          method: 'POST',
          body: { newPin }
        });
      }
    },

    // -------------------------------------------------------------
    // PAYMENTS & DIGITAL RECEIPTS
    // -------------------------------------------------------------
    Payments: {
      async initialize(paymentData) {
        return ApiClient.request('/payments/initialize', {
          method: 'POST',
          body: paymentData
        });
      },

      async verify(reference) {
        return ApiClient.request(`/payments/verify/${encodeURIComponent(reference)}`, {
          method: 'POST'
        });
      },

      async verifyLookup(refOrReceipt) {
        return ApiClient.request(`/payments/verify-lookup/${encodeURIComponent(refOrReceipt)}`);
      },

      async getReceipt(reference) {
        return ApiClient.request(`/payments/receipt/${encodeURIComponent(reference)}`);
      },

      async recordManual(paymentData) {
        return ApiClient.request('/payments/manual', {
          method: 'POST',
          body: paymentData
        });
      },

      async getLedger(params = {}) {
        const query = new URLSearchParams(params).toString();
        return ApiClient.request(`/payments${query ? `?${query}` : ''}`);
      },

      async getPublicLedger(params = {}) {
        const query = new URLSearchParams(params).toString();
        return ApiClient.request(`/payments/public-ledger${query ? `?${query}` : ''}`);
      },

      getExportCsvUrl() {
        return `${ApiClient.baseUrl}/payments/export/csv`;
      }
    },

    // -------------------------------------------------------------
    // ALUMNI MEMBERS
    // -------------------------------------------------------------
    Members: {
      async getAll(params = {}) {
        const query = new URLSearchParams(params).toString();
        return ApiClient.request(`/members${query ? `?${query}` : ''}`);
      },

      async getById(id) {
        return ApiClient.request(`/members/${id}`);
      },

      async create(memberData) {
        return ApiClient.request('/members', {
          method: 'POST',
          body: memberData
        });
      },

      async update(id, memberData) {
        return ApiClient.request(`/members/${id}`, {
          method: 'PUT',
          body: memberData
        });
      },

      async delete(id) {
        return ApiClient.request(`/members/${id}`, {
          method: 'DELETE'
        });
      },

      getExportCsvUrl() {
        return `${ApiClient.baseUrl}/members/export/csv`;
      }
    },

    // -------------------------------------------------------------
    // CAPITAL PROJECTS
    // -------------------------------------------------------------
    Projects: {
      async getAll(params = {}) {
        const query = new URLSearchParams(params).toString();
        return ApiClient.request(`/projects${query ? `?${query}` : ''}`);
      },

      async getById(id) {
        return ApiClient.request(`/projects/${id}`);
      },

      async create(projectData) {
        return ApiClient.request('/projects', {
          method: 'POST',
          body: projectData
        });
      },

      async update(id, projectData) {
        return ApiClient.request(`/projects/${id}`, {
          method: 'PUT',
          body: projectData
        });
      },

      async allocateFunds(id, addedAmount, donorName) {
        return ApiClient.request(`/projects/${id}/allocate`, {
          method: 'POST',
          body: { addedAmount, donorName }
        });
      },

      async delete(id) {
        return ApiClient.request(`/projects/${id}`, {
          method: 'DELETE'
        });
      },

      async clearAll() {
        return ApiClient.request('/projects', {
          method: 'DELETE'
        });
      }
    },

    // -------------------------------------------------------------
    // LEADERSHIP COUNCIL (SUPABASE DIRECT + REALTIME CLOUD)
    // -------------------------------------------------------------
    Leadership: {
      async getAll() {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const { data, error } = await sb.from('leadership').select('*').order('display_order', { ascending: true });
            if (!error && Array.isArray(data)) {
              return {
                status: 'success',
                data: data.map(r => ({
                  id: r.id,
                  name: r.full_name,
                  position: r.office,
                  classYear: r.class_year || 'Class of 1995',
                  bio: r.bio || '',
                  photo: r.image_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
                  phone: r.phone || '',
                  email: r.email || '',
                  displayOrder: r.display_order || 0,
                  isPublished: r.is_published !== false
                }))
              };
            }
          } catch (e) {
            console.warn('[ApiClient.Leadership] Supabase fetch error:', e.message);
          }
        }
        return { status: 'success', data: [] };
      },

      async create(leaderData) {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const payload = {
              full_name: leaderData.name,
              office: leaderData.position,
              class_year: leaderData.classYear || 'Class of 1995',
              bio: leaderData.bio || '',
              image_url: leaderData.photo || '',
              phone: leaderData.phone || '',
              email: leaderData.email || '',
              display_order: Number(leaderData.displayOrder || 0),
              is_published: leaderData.isPublished !== false
            };
            if (leaderData.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leaderData.id)) {
              payload.id = leaderData.id;
            }
            const { data, error } = await sb.from('leadership').insert([payload]).select();
            if (!error && data && data[0]) {
              return {
                status: 'success',
                data: {
                  id: data[0].id,
                  name: data[0].full_name,
                  position: data[0].office,
                  classYear: data[0].class_year || 'Class of 1995',
                  bio: data[0].bio || '',
                  photo: data[0].image_url || leaderData.photo,
                  phone: data[0].phone || '',
                  email: data[0].email || '',
                  displayOrder: data[0].display_order || 0,
                  isPublished: data[0].is_published !== false
                }
              };
            }
            if (error) console.warn('[ApiClient.Leadership] Supabase insert error:', error.message);
          } catch (e) {
            console.warn('[ApiClient.Leadership] Supabase create exception:', e.message);
          }
        }
        return { status: 'error' };
      },

      async update(id, leaderData) {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const payload = {
              full_name: leaderData.name,
              office: leaderData.position,
              class_year: leaderData.classYear || 'Class of 1995',
              bio: leaderData.bio || '',
              image_url: leaderData.photo || '',
              phone: leaderData.phone || '',
              email: leaderData.email || '',
              display_order: Number(leaderData.displayOrder || 0),
              is_published: leaderData.isPublished !== false,
              updated_at: new Date().toISOString()
            };
            const { data, error } = await sb.from('leadership').update(payload).eq('id', id).select();
            if (!error) return { status: 'success', data };
            if (error) console.warn('[ApiClient.Leadership] Supabase update error:', error.message);
          } catch (e) {
            console.warn('[ApiClient.Leadership] Supabase update exception:', e.message);
          }
        }
        return { status: 'error' };
      },

      async delete(id) {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const { error } = await sb.from('leadership').delete().eq('id', id);
            if (!error) return { status: 'success' };
            if (error) console.warn('[ApiClient.Leadership] Supabase delete error:', error.message);
          } catch (e) {
            console.warn('[ApiClient.Leadership] Supabase delete exception:', e.message);
          }
        }
        return { status: 'error' };
      },

      async syncAll(leaders) {
        const sb = ApiClient.getSupabaseClient();
        if (!sb || !Array.isArray(leaders) || leaders.length === 0) return;
        try {
          const rows = leaders.map(l => {
            const row = {
              full_name: l.name,
              office: l.position,
              class_year: l.classYear || 'Class of 1995',
              bio: l.bio || '',
              image_url: l.photo || '',
              phone: l.phone || '',
              email: l.email || '',
              display_order: Number(l.displayOrder || 0),
              is_published: l.isPublished !== false
            };
            if (l.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(l.id)) {
              row.id = l.id;
            }
            return row;
          });
          const { error } = await sb.from('leadership').upsert(rows);
          if (error) console.warn('[ApiClient.Leadership.syncAll] Upsert error:', error.message);
        } catch (e) {
          console.warn('[ApiClient.Leadership.syncAll] Exception:', e.message);
        }
      },

      async reorder(items) {
        return this.syncAll(items);
      }
    },

    // -------------------------------------------------------------
    // DUES CATEGORIES (SUPABASE DIRECT + BACKEND FALLBACK)
    // -------------------------------------------------------------
    Categories: {
      async getAll() {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const { data, error } = await sb.from('payment_categories').select('*').order('created_at', { ascending: true });
            if (!error && Array.isArray(data)) {
              return {
                status: 'success',
                data: data.map(r => ({
                  id: r.id,
                  name: r.name,
                  type: r.type,
                  baseAmount: Number(r.base_amount || 0),
                  description: r.description || '',
                  active: r.is_active !== false
                }))
              };
            }
          } catch (e) {
            console.warn('[ApiClient.Categories] Supabase fetch error:', e.message);
          }
        }
        return ApiClient.request('/categories');
      },

      async create(catData) {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const payload = {
              id: catData.id,
              name: catData.name,
              type: catData.type || 'custom',
              base_amount: Number(catData.baseAmount || 0),
              description: catData.description || '',
              is_active: catData.active !== false
            };
            const { data, error } = await sb.from('payment_categories').upsert(payload).select();
            if (!error) return { status: 'success', data };
            console.warn('[ApiClient.Categories] Supabase create error:', error.message);
          } catch (e) {
            console.warn('[ApiClient.Categories] Supabase create exception:', e.message);
          }
        }
        return ApiClient.request('/categories', {
          method: 'POST',
          body: catData
        });
      },

      async update(id, catData) {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const payload = {
              name: catData.name,
              type: catData.type,
              base_amount: Number(catData.baseAmount || 0),
              description: catData.description,
              is_active: catData.active !== false
            };
            const { data, error } = await sb.from('payment_categories').update(payload).eq('id', id).select();
            if (!error) return { status: 'success', data };
            console.warn('[ApiClient.Categories] Supabase update error:', error.message);
          } catch (e) {
            console.warn('[ApiClient.Categories] Supabase update exception:', e.message);
          }
        }
        return ApiClient.request(`/categories/${id}`, {
          method: 'PUT',
          body: catData
        });
      },

      async delete(id) {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const { error } = await sb.from('payment_categories').delete().eq('id', id);
            if (!error) return { status: 'success' };
            console.warn('[ApiClient.Categories] Supabase delete error:', error.message);
          } catch (e) {
            console.warn('[ApiClient.Categories] Supabase delete exception:', e.message);
          }
        }
        return ApiClient.request(`/categories/${id}`, {
          method: 'DELETE'
        });
      },

      async syncAll(cats) {
        const sb = ApiClient.getSupabaseClient();
        if (!sb) return { ok: false, error: 'Supabase client unavailable' };
        for (const c of (cats || [])) {
          if (!c || !c.id || !c.name) return { ok: false, error: 'Category is missing an id or title' };
          if (String(c.id).length > 50) return { ok: false, error: `Identifier "${c.id}" exceeds 50 characters` };
        }
        try {
          // 1. Delete cloud rows that no longer exist in the admin list
          const ids = (cats || []).map(c => c.id);
          const delQuery = ids.length > 0
            ? sb.from('payment_categories').delete().not('id', 'in', `(${ids.map(i => '"' + String(i).replace(/"/g, '') + '"').join(',')})`)
            : sb.from('payment_categories').delete().not('id', 'is', null);
          const { error: delError } = await delQuery;
          if (delError) {
            // FK protection: a category still referenced by payments cannot be deleted; skip and continue
            console.warn('[ApiClient.Categories.syncAll] Delete removed rows note:', delError.message);
          }
          // 2. Upsert current rows
          if (ids.length > 0) {
            const rows = cats.map(c => ({
              id: c.id,
              name: c.name,
              type: c.type || 'custom',
              base_amount: Number(c.baseAmount || 0),
              description: c.description || '',
              is_active: c.active !== false
            }));
            const { error } = await sb.from('payment_categories').upsert(rows);
            if (error) {
              console.warn('[ApiClient.Categories.syncAll] Upsert error:', error.message);
              return { ok: false, error: error.message || 'Upsert failed' };
            }
          }
          return { ok: true };
        } catch (e) {
          console.warn('[ApiClient.Categories.syncAll] Exception:', e.message);
          return { ok: false, error: e.message || String(e) };
        }
      },

      async getPayers(id) {
        return ApiClient.request(`/categories/${id}/payers`);
      }
    },

    // -------------------------------------------------------------
    // ASSOCIATION CONFIG (SUPABASE DIRECT + BACKEND FALLBACK)
    // -------------------------------------------------------------
    Config: {
      async get() {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const { data, error } = await sb.from('system_config').select('*').eq('id', 1).maybeSingle();
            if (!error && data) {
              return {
                status: 'success',
                data: {
                  associationName: data.association_name || 'CIC ALUMNI 1995 SET',
                  slogan: data.slogan || 'Connecting the Past. Building the Future.',
                  monthlyDuesRate: Number(data.monthly_dues_rate || 5000),
                  activeGateway: data.active_gateway || 'Paystack',
                  presidentImage: data.president_image || 'images/president.jpg?v=2.0'
                }
              };
            }
          } catch (e) {
            console.warn('[ApiClient.Config] Supabase fetch error:', e.message);
          }
        }
        return ApiClient.request('/config');
      },

      async update(configData) {
        const sb = ApiClient.getSupabaseClient();
        if (sb && typeof sb.from === 'function') {
          try {
            const payload = {
              id: 1,
              association_name: configData.associationName,
              slogan: configData.slogan,
              monthly_dues_rate: configData.monthlyDuesRate !== undefined ? Number(configData.monthlyDuesRate) : undefined,
              president_image: configData.presidentImage
            };
            Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);
            const { data, error } = await sb.from('system_config').upsert(payload).select();
            if (!error) return { status: 'success', data };
            console.warn('[ApiClient.Config] Supabase update error:', error.message);
          } catch (e) {
            console.warn('[ApiClient.Config] Supabase update exception:', e.message);
          }
        }
        return ApiClient.request('/config', {
          method: 'PUT',
          body: configData
        });
      }
    },

    // -------------------------------------------------------------
    // EXECUTIVE REPORTS & DASHBOARD
    // -------------------------------------------------------------
    Reports: {
      async getDashboard() {
        return ApiClient.request('/reports/dashboard');
      },

      async getMonthly() {
        return ApiClient.request('/reports/monthly');
      }
    },

    // -------------------------------------------------------------
    // FILE / IMAGE UPLOADS (SUPABASE STORAGE & LOCAL FALLBACK)
    // -------------------------------------------------------------
    Upload: {
      /**
       * Supabase storage configuration state
       */
      preferSupabase: (function () {
        try {
          if (typeof localStorage !== 'undefined') {
            const saved = localStorage.getItem('cic_upload_provider');
            if (saved !== null) return saved === 'supabase';
          }
        } catch (_) {}
        return true; // Default to Supabase Storage endpoint
      })(),

      defaultBucket: (function () {
        try {
          if (typeof localStorage !== 'undefined') {
            const saved = localStorage.getItem('cic_supabase_bucket');
            if (saved && saved.trim()) return saved.trim();
          }
        } catch (_) {}
        return 'cic-uploads';
      })(),

      /**
       * Set upload provider preference ('supabase' | 'local')
       */
      setProvider(provider) {
        this.preferSupabase = provider === 'supabase';
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('cic_upload_provider', this.preferSupabase ? 'supabase' : 'local');
          }
        } catch (_) {}
        console.log(`[ApiClient.Upload] Provider preference updated: ${this.preferSupabase ? 'supabase' : 'local'}`);
      },

      /**
       * Set default Supabase storage bucket
       */
      setBucket(bucketName) {
        if (!bucketName) return;
        this.defaultBucket = bucketName.trim();
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('cic_supabase_bucket', this.defaultBucket);
          }
        } catch (_) {}
        console.log(`[ApiClient.Upload] Default bucket updated: ${this.defaultBucket}`);
      },

      /**
       * Upload file directly to Supabase Storage via /api/upload/supabase
       * @param {File|Blob} file
       * @param {string} [folder='general']
       * @param {string} [bucket]
       * @returns {Promise<{ success: boolean, url: string, provider: string, path: string }>}
       */
      async uploadToSupabase(file, folder = 'general', bucket = null) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('folder', folder);
        if (bucket || this.defaultBucket) {
          formData.append('bucket', bucket || this.defaultBucket);
        }

        return ApiClient.request('/upload/supabase', {
          method: 'POST',
          body: formData
        });
      },

      /**
       * Upload Base64 Data URL directly to Supabase Storage via /api/upload/supabase
       * @param {string} base64DataUrl
       * @param {string} [folder='general']
       * @param {string} [bucket]
       * @returns {Promise<{ success: boolean, url: string, provider: string, path: string }>}
       */
      async uploadBase64ToSupabase(base64DataUrl, folder = 'general', bucket = null) {
        return ApiClient.request('/upload/supabase', {
          method: 'POST',
          body: {
            base64: base64DataUrl,
            folder,
            bucket: bucket || this.defaultBucket
          }
        });
      },

      /**
       * High-level file upload: Routes to Supabase Storage with graceful fallback to standard /upload
       * @param {File|Blob} file
       * @param {string} [folder='general']
       * @param {Object} [options={}] - { useSupabase, bucket, fallback = true }
       * @returns {Promise<{ success: boolean, url: string, provider: string }>}
       */
      async uploadFile(file, folder = 'general', options = {}) {
        const useSupabase = options.useSupabase !== undefined ? options.useSupabase : this.preferSupabase;
        const fallback = options.fallback !== false;

        if (useSupabase) {
          try {
            const res = await this.uploadToSupabase(file, folder, options.bucket);
            if (res && res.url) return res;
          } catch (err) {
            console.warn('[ApiClient.Upload] Supabase upload failed, falling back to standard upload:', err.message);
            if (!fallback) throw err;
          }
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('folder', folder);
        return ApiClient.request('/upload', {
          method: 'POST',
          body: formData
        });
      },

      /**
       * High-level Base64 upload: Routes to Supabase Storage with graceful fallback to standard /upload
       * @param {string} base64DataUrl
       * @param {string} [folder='general']
       * @param {Object} [options={}] - { useSupabase, bucket, fallback = true }
       * @returns {Promise<{ success: boolean, url: string, provider: string }>}
       */
      async uploadBase64(base64DataUrl, folder = 'general', options = {}) {
        const useSupabase = options.useSupabase !== undefined ? options.useSupabase : this.preferSupabase;
        const fallback = options.fallback !== false;

        if (useSupabase) {
          try {
            const res = await this.uploadBase64ToSupabase(base64DataUrl, folder, options.bucket);
            if (res && res.url) return res;
          } catch (err) {
            console.warn('[ApiClient.Upload] Supabase Base64 upload failed, falling back to standard upload:', err.message);
            if (!fallback) throw err;
          }
        }

        return ApiClient.request('/upload', {
          method: 'POST',
          body: { base64: base64DataUrl, folder }
        });
      }
    },

    // -------------------------------------------------------------
    // BIDIRECTIONAL SYNC ENGINE (SUPABASE DIRECT + BACKEND REST)
    // -------------------------------------------------------------
    subscribeToRealtimeSync(sb) {
      if (!sb || typeof sb.channel !== 'function') return;
      if (window._categoriesConfigRealtimeSubscribed) return;
      window._categoriesConfigRealtimeSubscribed = true;

      try {
        sb.channel('realtime-categories-config')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_categories' }, async () => {
            console.log('🔄 Live Realtime update received for payment_categories');
            const res = await ApiClient.Categories.getAll();
            if (res && res.data && typeof window.DataStore?.saveCategories === 'function') {
              window.DataStore.saveCategories(res.data, false);
            }
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'system_config' }, async () => {
            console.log('🔄 Live Realtime update received for system_config');
            const res = await ApiClient.Config.get();
            if (res && res.data && typeof window.DataStore?.saveConfig === 'function') {
              const cur = window.DataStore.getConfig() || {};
              window.DataStore.saveConfig({ ...cur, ...res.data }, false);
            }
          })
          .subscribe();
      } catch (err) {
        console.warn('[Realtime] Categories/Config subscription note:', err.message);
      }
    },

    async syncWithLocalStorage() {
      let supabaseSynced = false;
      const sb = this.getSupabaseClient();

      // 1. Direct Supabase Cloud Synchronization (Zero-dependency & instant)
      if (sb) {
        try {
          // Sync Config
          try {
            const cfgRes = await this.Config.get();
            if (cfgRes?.data && typeof window.DataStore?.saveConfig === 'function') {
              const cur = window.DataStore.getConfig() || {};
              window.DataStore.saveConfig({ ...cur, ...cfgRes.data }, false);
              supabaseSynced = true;
            }
          } catch (_) {}

          // Sync Categories (retry once on transient failure)
          try {
            let catRes = null;
            for (let attempt = 0; attempt < 2; attempt++) {
              try {
                const r = await this.Categories.getAll();
                if (r && Array.isArray(r.data)) { catRes = r; break; }
              } catch (e) {
                if (attempt === 1) throw e;
              }
              await new Promise(res => setTimeout(res, 1200));
            }
            if (catRes && Array.isArray(catRes.data) && typeof window.DataStore?.saveCategories === 'function') {
              window.DataStore.saveCategories(catRes.data, false);
              supabaseSynced = true;
            }
          } catch (_) {}

          // Subscribe to live Realtime database push notifications
          this.subscribeToRealtimeSync(sb);
        } catch (sbErr) {
          console.warn('[ApiClient] Supabase direct sync note:', sbErr.message);
        }
      }

      // 2. Secondary Node.js / Express Backend Sync (if custom server is explicitly configured)
      if (!this.baseUrl) {
        if (supabaseSynced && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('datastore:synced'));
        }
        return Boolean(supabaseSynced);
      }

      const isUp = await this.ping();
      if (!isUp) {
        if (supabaseSynced && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('datastore:synced'));
        }
        return Boolean(supabaseSynced);
      }

      if (typeof window !== 'undefined' && window._CIC_DEBUG) console.log(`⚡ Render backend connected (${this.baseUrl}). Synchronizing LocalStorage cache with database...`);

      try {
        // Sync Config
        try {
          const cfgRes = await this.Config.get();
          if (cfgRes?.data && typeof window.DataStore?.saveConfig === 'function') {
            window.DataStore.saveConfig({
              ...cfgRes.data,
              backendUrl: ApiClient.backendUrl,
              apiUrl: ApiClient.baseUrl
            }, false);
          }
        } catch (_) {}

        // Sync Categories
        try {
          const catRes = await this.Categories.getAll();
          if (catRes?.data && Array.isArray(catRes.data) && catRes.data.length > 0 && typeof window.DataStore?.saveCategories === 'function') {
            window.DataStore.saveCategories(catRes.data, false);
          }
        } catch (_) {}

        // Sync Projects
        try {
          const prjRes = await this.Projects.getAll();
          if (prjRes?.data && Array.isArray(prjRes.data) && prjRes.data.length > 0 && typeof window.DataStore?.saveProjects === 'function') {
            window.DataStore.saveProjects(prjRes.data);
          }
        } catch (_) {}

        // Sync Leadership
        try {
          const leadRes = await this.Leadership.getAll();
          if (leadRes?.data && Array.isArray(leadRes.data) && leadRes.data.length > 0 && typeof window.DataStore?.saveLeadership === 'function') {
            window.DataStore.saveLeadership(leadRes.data);
          }
        } catch (_) {}

        // Sync Members
        try {
          const memRes = await this.Members.getAll({ all: 'true' });
          if (memRes?.data && Array.isArray(memRes.data) && memRes.data.length > 0 && typeof window.DataStore?.saveMembers === 'function') {
            window.DataStore.saveMembers(memRes.data);
          }
        } catch (_) {}

        // Sync Payments
        try {
          const payRes = await this.Payments.getLedger({ all: 'true' });
          if (payRes?.data && Array.isArray(payRes.data) && payRes.data.length > 0 && typeof window.DataStore?.savePayments === 'function') {
            window.DataStore.savePayments(payRes.data);
          }
        } catch (_) {}

        if (typeof window !== 'undefined' && window._CIC_DEBUG) console.log('✅ Full synchronization complete. LocalStorage updated with database records.');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('datastore:synced'));
        }
        return true;
      } catch (err) {
        console.warn('⚠️ Sync encountered warning:', err.message);
        return false;
      }
    }
  };

  // Auto-run sync on startup when DOM is ready
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => ApiClient.syncWithLocalStorage(), 150);
      });
    } else {
      setTimeout(() => ApiClient.syncWithLocalStorage(), 150);
    }
  }

  window.ApiClient = ApiClient;
})(typeof window !== 'undefined' ? window : globalThis);
