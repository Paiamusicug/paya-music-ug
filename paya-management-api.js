"use strict";

const express = require("express");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");

const MANAGEMENT_EMAIL = "payamusic361@gmail.com";
const MAX_PAGE_SIZE = 100;

function safeEqual(candidate, configured) {
  if (!candidate || !configured) return false;
  const left = Buffer.from(String(candidate));
  const right = Buffer.from(String(configured));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function createPayaManagementRouter({ supabase }) {
  if (!supabase) throw new Error("Paya management API requires a Supabase client");

  const router = express.Router();

  router.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many management API requests. Please try again later." }
  }));

  // Keys are independent, long random secrets stored only in Render environment settings.
  // A write key can read and write; the owner key can read, write and access protected user data.
  router.use((req, res, next) => {
    const match = String(req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
    const token = match ? match[1].trim() : "";
    const read = safeEqual(token, process.env.PAYA_MCP_READ_KEY);
    const write = safeEqual(token, process.env.PAYA_MCP_WRITE_KEY);
    const owner = safeEqual(token, process.env.PAYA_MCP_OWNER_KEY);

    if (!read && !write && !owner) {
      return res.status(401).json({ error: "Valid Paya management API credentials are required." });
    }

    req.payaApiAccess = owner ? "owner" : write ? "write" : "read";
    req.payaApiActor = MANAGEMENT_EMAIL;
    next();
  });

  function requireWrite(req, res, next) {
    if (!["write", "owner"].includes(req.payaApiAccess)) {
      return res.status(403).json({ error: "This action requires a Paya management write key." });
    }
    next();
  }

  function requireOwner(req, res, next) {
    if (req.payaApiAccess !== "owner") {
      return res.status(403).json({ error: "This action requires the separate Paya owner key." });
    }
    next();
  }

  function pageOptions(query) {
    const page = Math.max(1, Math.min(100000, Number.parseInt(query.page, 10) || 1));
    const limit = Math.max(1, Math.min(MAX_PAGE_SIZE, Number.parseInt(query.limit, 10) || 25));
    return { page, limit, from: (page - 1) * limit, to: (page * limit) - 1 };
  }

  function audit(action, req, details = {}) {
    // Do not log credentials or request bodies. This creates an operational audit trail in Render logs.
    console.info(JSON.stringify({
      event: "paya_management_api",
      action,
      actor: req.payaApiActor,
      access: req.payaApiAccess,
      at: new Date().toISOString(),
      request_id: req.get("x-request-id") || null,
      details
    }));
  }

  router.get("/health", (req, res) => {
    res.json({ service: "Paya Music UG Management API", status: "ok", access: req.payaApiAccess });
  });

  router.get("/dashboard", async (req, res) => {
    try {
      const [users, songs, publishedSongs, artists, news] = await Promise.all([
        supabase.from("users").select("id", { count: "exact", head: true }),
        supabase.from("songs").select("id", { count: "exact", head: true }),
        supabase.from("songs").select("id", { count: "exact", head: true }).eq("status", "approved"),
        supabase.from("users").select("id", { count: "exact", head: true }).in("account_type", ["artist", "artist_dj"]),
        supabase.from("news").select("id", { count: "exact", head: true }).eq("status", "published")
      ]);
      for (const result of [users, songs, publishedSongs, artists, news]) {
        if (result.error) throw result.error;
      }
      res.json({
        accounts: users.count || 0,
        songs: songs.count || 0,
        published_songs: publishedSongs.count || 0,
        artist_accounts: artists.count || 0,
        published_news: news.count || 0
      });
    } catch (error) {
      console.error("Paya management dashboard failed:", error.message);
      res.status(500).json({ error: "Could not load Paya dashboard statistics." });
    }
  });

  router.get("/earnings", async (req, res) => {
    try {
      const { data, error } = await supabase.from("paya_earnings_ledger")
        .select("id, source, source_reference, song_id, amount_minor, currency, status, description, occurred_at, confirmed_at")
        .order("occurred_at", { ascending: false }).limit(500);
      if (error) throw error;
      const totals = {};
      for (const row of data || []) {
        const currency = String(row.currency || "UGX").trim();
        if (!totals[currency]) totals[currency] = { confirmed_minor: 0, pending_minor: 0, entries: 0 };
        totals[currency].entries += 1;
        if (row.status === "confirmed") totals[currency].confirmed_minor += Number(row.amount_minor || 0);
        if (row.status === "pending") totals[currency].pending_minor += Number(row.amount_minor || 0);
      }
      res.json({ wallet: { totals_by_currency: totals, entries: data || [], note: "Only confirmed real receipts count as earned money. Downloads and advert delivery metrics are not cash receipts." } });
    } catch (error) {
      console.error("Paya wallet read failed:", error.message);
      res.status(503).json({ error: "Wallet is not ready. The approved database migration may not have been applied." });
    }
  });

  router.post("/earnings/receipts", requireOwner, async (req, res) => {
    try {
      const body = req.body || {};
      const source = String(body.source || "");
      const reference = String(body.source_reference || "").trim().slice(0, 180);
      const currency = String(body.currency || "").trim().toUpperCase();
      const amount = Number(body.amount_minor);
      const description = String(body.description || "").trim().slice(0, 500);
      if (!["advertiser_payment", "ad_network", "direct_sponsorship"].includes(source)) return res.status(400).json({ error: "Unsupported receipt source." });
      if (!reference || !description || !Number.isSafeInteger(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(currency)) return res.status(400).json({ error: "Provide a unique receipt reference, description, positive amount, and 3-letter currency." });
      const { data, error } = await supabase.from("paya_earnings_ledger").insert({
        source, source_reference: reference, amount_minor: amount, currency,
        status: "confirmed", description, occurred_at: body.occurred_at || new Date().toISOString(),
        confirmed_at: new Date().toISOString(),
        metadata: { entered_via: "owner_management_api", evidence_note: String(body.evidence_note || "").slice(0, 300) }
      }).select("id, source, source_reference, amount_minor, currency, status, description, occurred_at, confirmed_at").single();
      if (error) {
        if (error.code === "23505") return res.status(409).json({ error: "That receipt reference has already been recorded." });
        throw error;
      }
      audit("earnings_receipt_confirmed", req, { ledger_id: data.id, source, currency, amount_minor: amount });
      res.status(201).json({ receipt: data, message: "Record only money Paya has actually received." });
    } catch (error) {
      console.error("Paya wallet receipt entry failed:", error.message);
      res.status(503).json({ error: "Could not record receipt. Check the wallet migration." });
    }
  });

  router.get("/songs", async (req, res) => {
    try {
      const { page, limit, from, to } = pageOptions(req.query);
      const q = String(req.query.q || "").trim().slice(0, 100).replace(/[,%()]/g, " ");
      const status = String(req.query.status || "").trim().slice(0, 30);
      let query = supabase.from("songs")
        .select("id, title, artist, country, genre, description, cover_url, status, uploader_id, created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);
      if (q) query = query.or("title.ilike.%" + q + "%,artist.ilike.%" + q + "%,genre.ilike.%" + q + "%");
      if (status) query = query.eq("status", status);
      const { data, error, count } = await query;
      if (error) throw error;
      res.json({ songs: data || [], page, limit, total: count || 0 });
    } catch (error) {
      console.error("Paya management songs query failed:", error.message);
      res.status(500).json({ error: "Could not load songs." });
    }
  });

  router.patch("/songs/:id", requireWrite, async (req, res) => {
    try {
      const body = req.body || {};
      const updates = {};
      if (typeof body.title === "string") updates.title = body.title.trim().slice(0, 120);
      if (typeof body.artist === "string") updates.artist = body.artist.trim().slice(0, 120);
      if (typeof body.country === "string") updates.country = body.country.trim().slice(0, 80);
      if (typeof body.genre === "string") updates.genre = body.genre.trim().slice(0, 60);
      if (typeof body.description === "string") updates.description = body.description.trim().slice(0, 500);
      if (typeof body.cover_url === "string") {
        const url = body.cover_url.trim();
        if (url && !url.startsWith("https://") && !url.startsWith("/")) {
          return res.status(400).json({ error: "Artwork URL must use HTTPS or a site-relative path." });
        }
        updates.cover_url = url;
      }
      if (typeof body.status === "string") {
        if (!["approved", "pending", "rejected"].includes(body.status)) {
          return res.status(400).json({ error: "Unsupported song status." });
        }
        updates.status = body.status;
      }
      if (!Object.keys(updates).length) {
        return res.status(400).json({ error: "Provide at least one supported song field to update." });
      }
      if (("title" in updates && !updates.title) || ("artist" in updates && !updates.artist)) {
        return res.status(400).json({ error: "Song title and artist cannot be empty." });
      }
      const { data, error } = await supabase.from("songs")
        .update(updates).eq("id", req.params.id)
        .select("id, title, artist, country, genre, description, cover_url, status, uploader_id, created_at")
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Song not found." });
      audit("song_updated", req, { song_id: String(req.params.id), fields: Object.keys(updates) });
      res.json({ song: data, updated_fields: Object.keys(updates) });
    } catch (error) {
      console.error("Paya management song update failed:", error.message);
      res.status(500).json({ error: "Could not update song." });
    }
  });

  router.get("/artists", async (req, res) => {
    try {
      const { page, limit, from, to } = pageOptions(req.query);
      const q = String(req.query.q || "").trim().slice(0, 100);
      let query = supabase.from("users")
        .select("id, name, account_type, bio, avatar_url, cover_url, created_at", { count: "exact" })
        .in("account_type", ["artist", "artist_dj"])
        .order("created_at", { ascending: false })
        .range(from, to);
      if (q) query = query.ilike("name", "%" + q.replace(/[,%()]/g, " ") + "%");
      const { data, error, count } = await query;
      if (error) throw error;
      res.json({ artists: data || [], page, limit, total: count || 0 });
    } catch (error) {
      console.error("Paya management artists query failed:", error.message);
      res.status(500).json({ error: "Could not load artist accounts." });
    }
  });

  router.patch("/artists/:id", requireWrite, async (req, res) => {
    try {
      const body = req.body || {};
      const updates = {};
      if (typeof body.name === "string") updates.name = body.name.trim().slice(0, 120);
      if (typeof body.bio === "string") updates.bio = body.bio.trim().slice(0, 1000);
      if (typeof body.avatar_url === "string") {
        if (body.avatar_url && !body.avatar_url.startsWith("https://") && !body.avatar_url.startsWith("/")) {
          return res.status(400).json({ error: "Avatar URL must use HTTPS or a site-relative path." });
        }
        updates.avatar_url = body.avatar_url;
      }
      if (typeof body.cover_url === "string") {
        if (body.cover_url && !body.cover_url.startsWith("https://") && !body.cover_url.startsWith("/")) {
          return res.status(400).json({ error: "Cover URL must use HTTPS or a site-relative path." });
        }
        updates.cover_url = body.cover_url;
      }
      if (!Object.keys(updates).length) return res.status(400).json({ error: "Provide artist fields to update." });
      if ("name" in updates && !updates.name) return res.status(400).json({ error: "Artist name cannot be empty." });
      const { data, error } = await supabase.from("users").update(updates)
        .eq("id", req.params.id).neq("role", "owner")
        .select("id, name, account_type, bio, avatar_url, cover_url").maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Artist account not found or protected." });
      audit("artist_updated", req, { artist_id: String(req.params.id), fields: Object.keys(updates) });
      res.json({ artist: data });
    } catch (error) {
      console.error("Paya management artist update failed:", error.message);
      res.status(500).json({ error: "Could not update artist account." });
    }
  });

  router.get("/news", async (req, res) => {
    try {
      const { page, limit, from, to } = pageOptions(req.query);
      const status = String(req.query.status || "published").trim().slice(0, 30);
      let query = supabase.from("news")
        .select("id, title, content, category, image_url, status, author_id, published_at, created_at", { count: "exact" })
        .order("created_at", { ascending: false }).range(from, to);
      if (status) query = query.eq("status", status);
      const { data, error, count } = await query;
      if (error) throw error;
      res.json({ news: data || [], page, limit, total: count || 0 });
    } catch (error) {
      console.error("Paya management news query failed:", error.message);
      res.status(500).json({ error: "Could not load news." });
    }
  });

  router.patch("/news/:id", requireWrite, async (req, res) => {
    try {
      const body = req.body || {};
      const updates = {};
      if (typeof body.title === "string") updates.title = body.title.trim().slice(0, 200);
      if (typeof body.content === "string") updates.content = body.content.trim().slice(0, 10000);
      if (typeof body.category === "string") updates.category = body.category.trim().slice(0, 60);
      if (typeof body.image_url === "string") updates.image_url = body.image_url.trim() || null;
      if (typeof body.status === "string") {
        if (!["pending", "published", "rejected"].includes(body.status)) {
          return res.status(400).json({ error: "Unsupported news status." });
        }
        updates.status = body.status;
        updates.published_at = body.status === "published" ? new Date().toISOString() : null;
      }
      if (!Object.keys(updates).length) return res.status(400).json({ error: "Provide news fields to update." });
      if (("title" in updates && !updates.title) || ("content" in updates && !updates.content)) {
        return res.status(400).json({ error: "News title and content cannot be empty." });
      }
      const { data, error } = await supabase.from("news").update(updates)
        .eq("id", req.params.id)
        .select("id, title, content, category, image_url, status, author_id, published_at, created_at")
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: "News article not found." });
      audit("news_updated", req, { news_id: String(req.params.id), fields: Object.keys(updates) });
      res.json({ article: data });
    } catch (error) {
      console.error("Paya management news update failed:", error.message);
      res.status(500).json({ error: "Could not update news article." });
    }
  });

  // Personal data and account records require a separate owner credential.
  router.get("/users", requireOwner, async (req, res) => {
    try {
      const { page, limit, from, to } = pageOptions(req.query);
      const q = String(req.query.q || "").trim().slice(0, 100);
      let query = supabase.from("users")
        .select("id, name, email, role, account_type, created_at", { count: "exact" })
        .order("created_at", { ascending: false }).range(from, to);
      if (q) query = query.or("name.ilike.%" + q.replace(/[,%()]/g, " ") + "%,email.ilike.%" + q.replace(/[,%()]/g, " ") + "%");
      const { data, error, count } = await query;
      if (error) throw error;
      res.json({ users: data || [], page, limit, total: count || 0 });
    } catch (error) {
      console.error("Paya management users query failed:", error.message);
      res.status(500).json({ error: "Could not load registered accounts." });
    }
  });

  audit("api_access", { payaApiActor: MANAGEMENT_EMAIL, payaApiAccess: "startup", get: () => null }, { initialized: true });
  return router;
}

module.exports = { createPayaManagementRouter };
