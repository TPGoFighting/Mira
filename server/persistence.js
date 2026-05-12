import fs from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const STORAGE_MODE_SUPABASE = "supabase";
const STORAGE_MODE_JSON = "json-file";

export function createPersistence({
  seedDataPath,
  fileDataPath,
  normalizeData,
  settingsDefaults,
  defaultAgentConfig,
}) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const storageMode = supabaseUrl && supabaseServiceRoleKey ? STORAGE_MODE_SUPABASE : STORAGE_MODE_JSON;
  const supabase =
    storageMode === STORAGE_MODE_SUPABASE
      ? createClient(supabaseUrl, supabaseServiceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  async function readSeedData() {
    const raw = await fs.readFile(seedDataPath, "utf8");
    return normalizeData(JSON.parse(raw.replace(/^\uFEFF/, "")));
  }

  function initialDataForAccount(accountContext = {}) {
    const name = accountContext.name || settingsDefaults.profile.name;
    const email = accountContext.email || settingsDefaults.profile.email;
    const role = accountContext.role || settingsDefaults.profile.role;
    const avatarUrl = accountContext.avatarUrl || "";
    return normalizeData({
      profile: { name, email, avatarUrl, password_hash: "" },
      progress: 72,
      targetActions: 8,
      tasks: [],
      schedule: [],
      memories: [],
      settings: {
        ...settingsDefaults,
        profile: {
          ...settingsDefaults.profile,
          name,
          email,
          role,
          avatarUrl,
        },
      },
      agentConfig: defaultAgentConfig(),
      conversations: [],
      messages: [],
    });
  }

  async function ensureJsonFile() {
    try {
      await fs.access(fileDataPath);
    } catch {
      const seed = await fs.readFile(seedDataPath, "utf8");
      await fs.writeFile(fileDataPath, seed, "utf8");
    }
  }

  async function readJsonData() {
    await ensureJsonFile();
    const raw = await fs.readFile(fileDataPath, "utf8");
    return normalizeData(JSON.parse(raw.replace(/^\uFEFF/, "")));
  }

  async function writeJsonData(data) {
    await fs.writeFile(fileDataPath, `${JSON.stringify(normalizeData(data), null, 2)}\n`, "utf8");
  }

  function buildAccountPayload(data, accountContext = {}) {
    const preferredEmail =
      data.settings?.profile?.email ||
      data.profile?.email ||
      accountContext.email ||
      process.env.MIRA_ACCOUNT_EMAIL ||
      settingsDefaults.profile.email;
    const preferredName = data.settings?.profile?.name || data.profile?.name || accountContext.name || settingsDefaults.profile.name;
    const preferredRole = data.settings?.profile?.role || accountContext.role || settingsDefaults.profile.role;
    const preferredAvatar = data.settings?.profile?.avatarUrl || data.profile?.avatarUrl || accountContext.avatarUrl || "";

    return {
      email: String(preferredEmail || settingsDefaults.profile.email).trim().toLowerCase(),
      name: String(preferredName || settingsDefaults.profile.name).trim(),
      role: String(preferredRole || settingsDefaults.profile.role).trim(),
      avatar_url: String(preferredAvatar || "").trim(),
    password_hash: String(data.profile?.password_hash || "").trim(),
    };
  }

  async function requireSingle(result, context) {
    if (result.error) {
      throw new Error(`${context}: ${result.error.message}`);
    }
    return result.data;
  }

  async function hasAnyAccounts() {
    const result = await supabase.from("mira_accounts").select("id").limit(1);
    if (result.error) throw new Error(`check mira accounts: ${result.error.message}`);
    return Boolean(result.data?.length);
  }

  async function findPrimaryAccount(accountContext = {}) {
    const preferredEmail = String(accountContext.email || process.env.MIRA_ACCOUNT_EMAIL || "").trim().toLowerCase();
    if (preferredEmail) {
      const result = await supabase.from("mira_accounts").select("*").eq("email", preferredEmail).maybeSingle();
      if (result.error) throw new Error(`load mira account: ${result.error.message}`);
      if (result.data) return result.data;
      if (accountContext.email) return null;
    }

    const fallbackResult = await supabase
      .from("mira_accounts")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (fallbackResult.error) throw new Error(`load fallback mira account: ${fallbackResult.error.message}`);
    return fallbackResult.data;
  }

  async function upsertPrimaryAccount(data, accountContext = {}) {
    const payload = buildAccountPayload(data, accountContext);
    const existing = await findPrimaryAccount(accountContext);

    if (existing) {
      const updateResult = await supabase
        .from("mira_accounts")
        .update({
          email: payload.email,
          name: payload.name,
          role: payload.role,
          avatar_url: payload.avatar_url,
          password_hash: payload.password_hash,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      return requireSingle(updateResult, "update mira account");
    }

    const insertResult = await supabase
      .from("mira_accounts")
      .insert({
        email: payload.email,
        name: payload.name,
        role: payload.role,
        avatar_url: payload.avatar_url,
        password_hash: payload.password_hash,
      })
      .select("*")
      .single();
    return requireSingle(insertResult, "insert mira account");
  }

  function rowsToPayload(rows) {
    return rows.map((row) => ({
      ...(row.payload || {}),
      id: row.payload?.id ?? row.item_id,
    }));
  }

  async function replaceCollection(table, accountId, rows) {
    const deleteResult = await supabase.from(table).delete().eq("account_id", accountId);
    if (deleteResult.error) throw new Error(`clear ${table}: ${deleteResult.error.message}`);

    if (!rows.length) return;

    const insertResult = await supabase.from(table).insert(
      rows.map((payload, index) => ({
        item_id: Number(payload.id),
        account_id: accountId,
        sort_order: index,
        payload,
        updated_at: new Date().toISOString(),
      })),
    );
    if (insertResult.error) throw new Error(`insert ${table}: ${insertResult.error.message}`);
  }

  async function replaceConversationsAndMessages(accountId, data) {
    const deleteConversationResult = await supabase.from("mira_conversations").delete().eq("account_id", accountId);
    if (deleteConversationResult.error) {
      throw new Error(`clear mira_conversations: ${deleteConversationResult.error.message}`);
    }

    if (data.conversations.length) {
      const conversationInsert = await supabase.from("mira_conversations").insert(
        data.conversations.map((conversation) => ({
          id: conversation.id,
          account_id: accountId,
          title: conversation.title,
          model_config_id: conversation.modelConfigId || null,
          payload: conversation,
          created_at: conversation.createdAt,
          updated_at: conversation.updatedAt,
        })),
      );
      if (conversationInsert.error) throw new Error(`insert mira_conversations: ${conversationInsert.error.message}`);
    }

    if (data.messages.length) {
      const messageInsert = await supabase.from("mira_messages").insert(
        data.messages.map((message) => ({
          id: message.id,
          conversation_id: message.conversationId,
          role: message.role,
          content: message.content,
          actions: Array.isArray(message.actions) ? message.actions : [],
          created_at: message.createdAt,
        })),
      );
      if (messageInsert.error) throw new Error(`insert mira_messages: ${messageInsert.error.message}`);
    }
  }

  async function writeSupabaseData(data, accountContext = {}) {
    const normalized = normalizeData(data);
    const account = await upsertPrimaryAccount(normalized, accountContext);
    const timestamp = new Date().toISOString();
    const appStateResult = await supabase.from("mira_app_state").upsert(
      {
        account_id: account.id,
        progress: Number(normalized.progress ?? 72),
        target_actions: Number(normalized.targetActions ?? 8),
        settings: normalized.settings || settingsDefaults,
        agent_config: normalized.agentConfig || defaultAgentConfig(),
        updated_at: timestamp,
      },
      { onConflict: "account_id" },
    );
    if (appStateResult.error) throw new Error(`upsert mira_app_state: ${appStateResult.error.message}`);

    await replaceCollection("mira_tasks", account.id, normalized.tasks);
    await replaceCollection("mira_schedule_items", account.id, normalized.schedule);
    await replaceCollection("mira_memories", account.id, normalized.memories);
    await replaceConversationsAndMessages(account.id, normalized);

    return normalized;
  }

  async function hydrateFromSupabase(accountContext = {}) {
    const account = await findPrimaryAccount(accountContext);
    if (!account) return null;

    const [
      appStateResult,
      tasksResult,
      scheduleResult,
      memoriesResult,
      conversationsResult,
      messagesResult,
    ] = await Promise.all([
      supabase.from("mira_app_state").select("*").eq("account_id", account.id).maybeSingle(),
      supabase.from("mira_tasks").select("item_id, sort_order, payload").eq("account_id", account.id).order("sort_order", { ascending: true }),
      supabase
        .from("mira_schedule_items")
        .select("item_id, sort_order, payload")
        .eq("account_id", account.id)
        .order("sort_order", { ascending: true }),
      supabase.from("mira_memories").select("item_id, sort_order, payload").eq("account_id", account.id).order("sort_order", { ascending: true }),
      supabase
        .from("mira_conversations")
        .select("id, title, model_config_id, payload, created_at, updated_at")
        .eq("account_id", account.id)
        .order("updated_at", { ascending: false }),
      supabase
        .from("mira_messages")
        .select("id, conversation_id, role, content, actions, created_at, mira_conversations!inner(account_id)")
        .eq("mira_conversations.account_id", account.id)
        .order("created_at", { ascending: true }),
    ]);

    const appState = await requireSingle(appStateResult, "load mira_app_state");
    const taskRows = await requireSingle(tasksResult, "load mira_tasks");
    const scheduleRows = await requireSingle(scheduleResult, "load mira_schedule_items");
    const memoryRows = await requireSingle(memoriesResult, "load mira_memories");
    const conversationRows = await requireSingle(conversationsResult, "load mira_conversations");
    const messageRows = await requireSingle(messagesResult, "load mira_messages");

    const data = normalizeData({
      profile: {
        name: account.name,
        email: account.email,
        avatarUrl: account.avatar_url || "",
      },
      progress: appState?.progress ?? 72,
      targetActions: appState?.target_actions ?? 8,
      tasks: rowsToPayload(taskRows || []),
      schedule: rowsToPayload(scheduleRows || []),
      memories: rowsToPayload(memoryRows || []),
      settings: appState?.settings || settingsDefaults,
      agentConfig: appState?.agent_config || defaultAgentConfig(),
      conversations: (conversationRows || []).map((row) => ({
        ...(row.payload || {}),
        id: row.id,
        title: row.title,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        modelConfigId: row.model_config_id || row.payload?.modelConfigId || "mira-default",
      })),
      messages: (messageRows || []).map((row) => ({
        id: row.id,
        conversationId: row.conversation_id,
        role: row.role,
        content: row.content,
        createdAt: row.created_at,
        actions: Array.isArray(row.actions) ? row.actions : [],
      })),
    });

    return data;
  }

  async function readSupabaseData(accountContext = {}) {
    const existing = await hydrateFromSupabase(accountContext);
    if (existing) return existing;

    const nextData = (await hasAnyAccounts()) ? initialDataForAccount(accountContext) : await readSeedData();
    await writeSupabaseData(nextData, accountContext);
    return hydrateFromSupabase(accountContext);
  }

  return {
    storageMode,
    isSupabaseEnabled: storageMode === STORAGE_MODE_SUPABASE,
    async readData(accountContext = {}) {
      if (storageMode === STORAGE_MODE_SUPABASE) {
        return readSupabaseData(accountContext);
      }
      return readJsonData();
    },
    async writeData(data, accountContext = {}) {
      if (storageMode === STORAGE_MODE_SUPABASE) {
        await writeSupabaseData(data, accountContext);
        return;
      }
      await writeJsonData(data);
    },
  };
}
