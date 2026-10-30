// ---- automatic groups: "ILLIT Wonhee & IVE Liz" -> make sure ILLIT and IVE exist, with their members ----
const autoTried = new Map(); // normalized name -> Wikidata entity or null (once per visit)
async function findGroupEntity(q) {
  const k = gsq(q); if (!k || k.length < 2) return null;
  if (autoTried.has(k)) return autoTried.get(k);
  const hit = (await wdFindGroups(q)).find((c) => c.korean) || null; // exact name or other name only
  autoTried.set(k, hit);
  return hit;
}
// Which leading words of a guest part are a group? Tries the longest first: "Girls' Generation Taeyeon" -> "Girls' Generation".
async function groupFromPart(tokens) {
  for (let n = Math.min(tokens.length, 4); n >= 1; n--) {
    const name = tokens.slice(0, n).join(" ");
    const ent = await findGroupEntity(name);
    if (ent) return { name, ent, used: n };
  }
  return null;
}
async function createGroupFrom(name, ent, guestMembers) {
  // the same group may already exist under another spelling (e.g. Wikidata's label)
  const dup = [...state.groups.values()].find((g) => [g.name, ...(g.aliases || [])].some((a) => gsq(a) === gsq(ent.label) || gsq(a) === gsq(name)));
  if (dup) {
    if (![dup.name, ...(dup.aliases || [])].some((a) => gsq(a) === gsq(name))) await saveGroup(dup.id, { ...dup, aliases: [...(dup.aliases || []), name].slice(0, 10) });
    return null;
  }
  let found = [];
  try { const res = await lookupMembers(ent.label, ent.id); if (res.found) found = [...res.current, ...res.unsure]; } catch (e) { /* create with the guest names only */ }
  const extra = guestMembers.filter((m) => m && memberIndex(m, found) < 0).map((m) => ({ name: m }));
  const members = [...found, ...extra];
  let id = groupSlug(name), n = 2; while (state.groups.has(id)) id = groupSlug(name) + "-" + n++;
  const aliases = gsq(ent.label) !== gsq(name) ? [ent.label] : [];
  const g = { id, name, aliases, members, complete: found.length >= 2 };
  await saveGroup(id, g);
  return { g, fromWiki: found.length };
}
// Look at one guest text and create every group in it that is not registered yet.
async function autoGroupsForGuest(guest) {
  const created = [];
  let cur = null;
  for (const part of guestParts(guest)) {
    const tokens = part.split(/\s+/);
    const known = groupPrefix(tokens, [...state.groups.values()]);
    if (known) { cur = known.group; continue; }
    // "fromis_9 Hayoung & Jiwon": a lone name after a group is a member of that group
    if (cur && tokens.length === 1) continue;
    const hit = await groupFromPart(tokens);
    if (!hit) continue;
    // members named in this guest text for the new group: "ILLIT Wonhee & Minju" -> Wonhee, Minju
    const names = [tokens.slice(hit.used).join(" ")];
    const parts = guestParts(guest), at = parts.indexOf(part);
    for (const nx of parts.slice(at + 1)) { if (nx.split(/\s+/).length > 1) break; names.push(nx); }
    const made = await createGroupFrom(hit.name, hit.ent, names.map((x) => x.trim()).filter(Boolean));
    if (made) created.push(made);
    cur = state.groups.get(made ? made.g.id : "") || cur;
  }
  return created;
}
// Runs in the background after saving or importing episodes; never blocks the save.
async function autoGroupsFor(guests, opts = {}) {
  if (typeof lookupMembers !== "function" || !canEditNow() || state.gAutoBusy) return;
  const list = [...new Set((guests || []).filter(Boolean))];
  if (!list.length) return;
  state.gAutoBusy = true; if (opts.all) renderGroups();
  const created = []; let failed = false;
  for (const guest of list) {
    try { created.push(...await autoGroupsForGuest(guest)); }
    catch (e) { failed = true; break; }
  }
  state.gAutoBusy = false;
  renderGroups();
  if (created.length) {
    const names = created.map((c) => c.g.name);
    const what = names.length === 1 ? `Grupo ${names[0]} criado` : `Grupos ${names.slice(0, -1).join(", ")} e ${names[names.length - 1]} criados`;
    const det = created.length === 1 ? (created[0].fromWiki ? ` com ${created[0].g.members.length} integrantes do Wikidata` : " (preencha os integrantes)") : "";
    toast(`${what}${det}. Confira na aba Grupos.`);
  } else if (opts.all) toast(failed ? "Não consegui consultar o Wikidata agora. Tente de novo." : "Nenhum outro grupo de K-pop encontrado entre esses convidados.");
}
