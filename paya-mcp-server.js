"use strict";

const crypto = require("crypto");
const rateLimit = require("express-rate-limit");

const MANAGEMENT_EMAIL = "payamusic361@gmail.com";
const MAX_PAGE_SIZE = 50;

function safeEqual(candidate, configured) {
  if (!candidate || !configured) return false;
  const left = Buffer.from(String(candidate));
  const right = Buffer.from(String(configured));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function getAccessLevel(req) {
  const match = String(req.headers.authorization || "").match(/^Bearer\\s+(.+)$/i);
  const token = match ? match[1].trim() : "";
  const keys = [
    ["read", process.env.PAYA_MCP_READ_KEY],
    ["write", process.env.PAYA_MCP_WRITE_KEY],
    ["owner", process.env.PAYA_MCP_OWNER_KEY]
  ];
  const matches = keys.filter(([, key]) => safeEqual(token, key));
  return matches.length === 1 ? matches[0][0] : null;
}

function resultText(value) {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function failText(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}

async function mountPayaMcp(app, supabase) {
  const [{ createMcpHandler, McpServer }, { toNodeHandler }, zod] = await Promise.all([
    import("@modelcontextprotocol/server"),
    import("@modelcontextprotocol/node"),
    import("zod/v4")
  ]);
  const z = zod;

  const handler = createMcpHandler((ctx) => {
    const authInfo = ctx && ctx.http && ctx.http.authInfo;
    const access = authInfo && authInfo.clientId;
    const server = new McpServer({ name: "paya-music-ug-manager", version: "1.0.0" });

    const requireWrite = () => ["write", "owner"].includes(access);
    const requireOwner = () => access === "owner";

    server.registerTool("paya_dashboard", {
      title: "Paya dashboard",
      description: "Read Paya Music UG platform totals for registered accounts, songs, published songs, artists and published news.",
      inputSchema: z.object({})
    }, async () => {
      try {
        const [users, songs, publishedSongs, artists, news] = await Promise.all([
          supabase.from("users").select("id", { count: "exact", head: true }),
          supabase.from("songs").select("id", { count: "exact", head: true }),
          supabase.from("songs").select("id", { count: "exact", head: true }).eq("status", "approved"),
          supabase.from("users").select("id", { count: "exact", head: true }).in("account_type", ["artist", "artist_dj"]),
          supabase.from("news").select("id", { count: "exact", head: true }).eq("status", "published")
        ]);
        for (const item of [users, songs, publishedSongs, artists, news]) if (item.error) throw item.error;
        return resultText({
          accounts: users.count || 0,
          songs: songs.count || 0,
          published_songs: publishedSongs.count || 0,
          artist_accounts: artists.count || 0,
          published_news: news.count || 0
        });
      } catch (error) {
        console.error("Paya MCP dashboard error:", error.message);
        return failText("Could not load Paya dashboard statistics.");
      }
    });

    server.registerTool("paya_list_songs", {
      title: "Search Paya songs",
      description: "Search and list songs in the Paya catalogue. Returns at most 50 songs per call.",
      inputSchema: z.object({
        page: z.number().int().min(1).max(100000).optional(),
        limit: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
        query: z.string().max(100).optional(),
        status: z.enum(["approved", "pending", "rejected"]).optional()
      })
    }, async ({ page = 1, limit = 25, query: search = "", status }) => {
      try {
        const from = (page - 1) * limit;
        let request = supabase.from("songs")
          .select("id, title, artist, country, genre, description, cover_url, status, uploader_id, created_at", { count: "exact" })
          .order("created_at", { ascending: false }).range(from, from + limit - 1);
        const q = search.trim().replace(/[,%()]/g, " ");
        if (q) request = request.or("title.ilike.%" + q + "%,artist.ilike.%" + q + "%,genre.ilike.%" + q + "%");
        if (status) request = request.eq("status", status);
        const { data, error, count } = await request;
        if (error) throw error;
        return resultText({ songs: data || [], page, limit, total: count || 0 });
      } catch (error) {
        console.error("Paya MCP songs error:", error.message);
        return failText("Could not load songs.");
      }
    });

    server.registerTool("paya_list_artists", {
      title: "Search Paya artists",
      description: "List artist and artist-DJ accounts in Paya.",
      inputSchema: z.object({
        page: z.number().int().min(1).max(100000).optional(),
        limit: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
        query: z.string().max(100).optional()
      })
    }, async ({ page = 1, limit = 25, query = "" }) => {
      try {
        let request = supabase.from("users")
          .select("id, name, account_type, bio, avatar_url, cover_url, created_at", { count: "exact" })
          .in("account_type", ["artist", "artist_dj"])
          .order("created_at", { ascending: false })
          .range((page - 1) * limit, page * limit - 1);
        const q = query.trim().replace(/[,%()]/g, " ");
        if (q) request = request.ilike("name", "%" + q + "%");
        const { data, error, count } = await request;
        if (error) throw error;
        return resultText({ artists: data || [], page, limit, total: count || 0 });
      } catch (error) {
        console.error("Paya MCP artists error:", error.message);
        return failText("Could not load artist accounts.");
      }
    });

    server.registerTool("paya_list_news", {
      title: "List Paya news",
      description: "List Paya news articles, defaulting to published stories.",
      inputSchema: z.object({
        page: z.number().int().min(1).max(100000).optional(),
        limit: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
        status: z.enum(["pending", "published", "rejected"]).optional()
      })
    }, async ({ page = 1, limit = 25, status = "published" }) => {
      try {
        const { data, error, count } = await supabase.from("news")
          .select("id, title, content, category, image_url, status, author_id, published_at, created_at", { count: "exact" })
          .eq("status", status).order("created_at", { ascending: false })
          .range((page - 1) * limit, page * limit - 1);
        if (error) throw error;
        return resultText({ news: data || [], page, limit, total: count || 0 });
      } catch (error) {
        console.error("Paya MCP news error:", error.message);
        return failText("Could not load news articles.");
      }
    });

    server.registerTool("paya_update_song", {
      title: "Edit a Paya song",
      description: "Update supported song metadata. Requires a Paya management write credential. This does not upload or delete audio files.",
      inputSchema: z.object({
        id: z.union([z.string().min(1), z.number()]),
        title: z.string().max(120).optional(),
        artist: z.string().max(120).optional(),
        country: z.string().max(80).optional(),
        genre: z.string().max(60).optional(),
        description: z.string().max(500).optional(),
        cover_url: z.string().max(2000).optional(),
        status: z.enum(["approved", "pending", "rejected"]).optional()
      })
    }, async ({ id, ...fields }) => {
      if (!requireWrite()) return failText("This action requires a Paya management write credential.");
      const updates = {};
      for (const key of ["title", "artist", "country", "genre", "description"]) {
        if (typeof fields[key] === "string") updates[key] = fields[key].trim();
      }
      if (typeof fields.cover_url === "string") {
        const url = fields.cover_url.trim();
        if (url && !url.startsWith("https://") && !url.startsWith("/")) return failText("Artwork URL must use HTTPS or a site-relative path.");
        updates.cover_url = url;
      }
      if (fields.status) updates.status = fields.status;
      if (!Object.keys(updates).length) return failText("Provide at least one field to update.");
      if (("title" in updates && !updates.title) || ("artist" in updates && !updates.artist)) return failText("Song title and artist cannot be empty.");
      try {
        const { data, error } = await supabase.from("songs").update(updates).eq("id", id)
          .select("id, title, artist, country, genre, description, cover_url, status, uploader_id, created_at").maybeSingle();
        if (error) throw error;
        if (!data) return failText("Song not found.");
        console.info(JSON.stringify({ event: "paya_mcp_write", actor: MANAGEMENT_EMAIL, action: "song_updated", id: String(id), fields: Object.keys(updates), at: new Date().toISOString() }));
        return resultText({ song: data, updated_fields: Object.keys(updates) });
      } catch (error) {
        console.error("Paya MCP song update error:", error.message);
        return failText("Could not update song.");
      }
    });

    server.registerTool("paya_update_artist", {
      title: "Edit a Paya artist profile",
      description: "Update an artist's public name, bio, avatar or cover. Requires a Paya management write credential. Owner accounts are protected.",
      inputSchema: z.object({
        id: z.union([z.string().min(1), z.number()]),
        name: z.string().max(120).optional(),
        bio: z.string().max(1000).optional(),
        avatar_url: z.string().max(2000).optional(),
        cover_url: z.string().max(2000).optional()
      })
    }, async ({ id, ...fields }) => {
      if (!requireWrite()) return failText("This action requires a Paya management write credential.");
      const updates = {};
      for (const key of ["name", "bio", "avatar_url", "cover_url"]) {
        if (typeof fields[key] === "string") {
          const value = fields[key].trim();
          if (["avatar_url", "cover_url"].includes(key) && value && !value.startsWith("https://") && !value.startsWith("/")) return failText(key + " must use HTTPS or a site-relative path.");
          updates[key] = value;
        }
      }
      if (!Object.keys(updates).length) return failText("Provide at least one artist field to update.");
      if ("name" in updates && !updates.name) return failText("Artist name cannot be empty.");
      try {
        const { data, error } = await supabase.from("users").update(updates).eq("id", id).neq("role", "owner")
          .select("id, name, account_type, bio, avatar_url, cover_url").maybeSingle();
        if (error) throw error;
        if (!data) return failText("Artist account not found or protected.");
        console.info(JSON.stringify({ event: "paya_mcp_write", actor: MANAGEMENT_EMAIL, action: "artist_updated", id: String(id), fields: Object.keys(updates), at: new Date().toISOString() }));
        return resultText({ artist: data });
      } catch (error) {
        console.error("Paya MCP artist update error:", error.message);
        return failText("Could not update artist profile.");
      }
    });

    server.registerTool("paya_update_news", {
      title: "Edit a Paya news article",
      description: "Edit a news article or change its moderation status. Requires a Paya management write credential.",
      inputSchema: z.object({
        id: z.union([z.string().min(1), z.number()]),
        title: z.string().max(200).optional(),
        content: z.string().max(10000).optional(),
        category: z.string().max(60).optional(),
        image_url: z.string().max(2000).nullable().optional(),
        status: z.enum(["pending", "published", "rejected"]).optional()
      })
    }, async ({ id, ...fields }) => {
      if (!requireWrite()) return failText("This action requires a Paya management write credential.");
      const updates = {};
      for (const key of ["title", "content", "category"]) if (typeof fields[key] === "string") updates[key] = fields[key].trim();
      if (fields.image_url !== undefined) updates.image_url = fields.image_url ? fields.image_url.trim() : null;
      if (fields.status) {
        updates.status = fields.status;
        updates.published_at = fields.status === "published" ? new Date().toISOString() : null;
      }
      if (!Object.keys(updates).length) return failText("Provide at least one news field to update.");
      if (("title" in updates && !updates.title) || ("content" in updates && !updates.content)) return failText("News title and content cannot be empty.");
      try {
        const { data, error } = await supabase.from("news").update(updates).eq("id", id)
          .select("id, title, content, category, image_url, status, author_id, published_at, created_at").maybeSingle();
        if (error) throw error;
        if (!data) return failText("News article not found.");
        console.info(JSON.stringify({ event: "paya_mcp_write", actor: MANAGEMENT_EMAIL, action: "news_updated", id: String(id), fields: Object.keys(updates), at: new Date().toISOString() }));
        return resultText({ article: data });
      } catch (error) {
        console.error("Paya MCP news update error:", error.message);
        return failText("Could not update news article.");
      }
    });

    server.registerTool("paya_list_users", {
      title: "Find registered Paya users",
      description: "Search registered accounts. Returns email addresses and therefore requires the separate Paya owner credential.",
      inputSchema: z.object({
        page: z.number().int().min(1).max(100000).optional(),
        limit: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
        query: z.string().max(100).optional()
      })
    }, async ({ page = 1, limit = 25, query = "" }) => {
      if (!requireOwner()) return failText("This action requires the separate Paya owner credential.");
      try {
        let request = supabase.from("users")
          .select("id, name, email, role, account_type, created_at", { count: "exact" })
          .order("created_at", { ascending: false }).range((page - 1) * limit, page * limit - 1);
        const q = query.trim().replace(/[,%()]/g, " ");
        if (q) request = request.or("name.ilike.%" + q + "%,email.ilike.%" + q + "%");
        const { data, error, count } = await request;
        if (error) throw error;
        return resultText({ users: data || [], page, limit, total: count || 0 });
      } catch (error) {
        console.error("Paya MCP users error:", error.message);
        return failText("Could not load registered accounts.");
      }
    });

    return server;
  }, { responseMode: "json" });

  const nodeHandler = toNodeHandler(handler);
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false
  });

  app.all("/mcp", limiter, (req, res) => {
    const match = String(req.headers.authorization || "").match(/^Bearer\\s+(.+)$/i);
    const token = match ? match[1].trim() : "";
    const access = getAccessLevel(req);
    if (!access) return res.status(401).json({ error: "Valid Paya management API credentials are required." });
    // The SDK adapter forwards req.auth to the MCP factory as ctx.authInfo.
    req.auth = { token, clientId: access, scopes: [] };
    return nodeHandler(req, res, req.body);
  });

  console.info("Paya MCP Streamable HTTP endpoint mounted at /mcp (credentials required).");
}

module.exports = { mountPayaMcp };
