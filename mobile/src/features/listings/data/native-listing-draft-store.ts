import { Directory, File, Paths } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import type { ListingDraftStore } from "../business/listing-draft-store";
import { parseDraftDocument } from "../business/listing-draft-store";
const segment = (id: string) => encodeURIComponent(id).replace(/\./g, "%2E");
export function createNativeListingDraftStore(): ListingDraftStore {
 const root = () => new Directory(Paths.document, "listing-drafts-v1");
 const account = (id: string) => new Directory(root(), segment(id));
 const folder = (id: string, draft: string) => new Directory(account(id), segment(draft));
 const initialize = (dir: Directory) => { if (!dir.exists) dir.create({ intermediates: true, idempotent: true }); };
 const copies = new Map<string,string>();
 const snapshots = (dir: Directory) => dir.exists ? dir.list().filter((f): f is File => f instanceof File && /^draft-\d{12}\.json$/.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name)) : [];
 return {
 async read(accountId, draftId) {
   const dir = folder(accountId, draftId), file = snapshots(dir).at(-1);
   if (!file) return null;
   // Never fall back to an older key/payload after a corrupt newest checkpoint.
   const document = parseDraftDocument(JSON.parse(await file.text()), accountId, draftId);
   for (const entry of document.images) {
     const pending = !entry.media || Date.parse(entry.media.expiresAt) <= Date.now();
     if (pending) {
       entry.status = "error";
       entry.error = entry.asset.uri.startsWith(dir.uri.replace(/\/+$/, "") + "/") && new File(entry.asset.uri).exists
         ? "Ảnh chưa tải xong hoặc đã hết hạn. Hãy thử tải lại trước khi lưu tin."
         : "Không còn file ảnh trên thiết bị. Hãy xóa ảnh này và chọn lại.";
     }
   }
   return document;
 },
 async write(document) {
   const data = parseDraftDocument(JSON.parse(JSON.stringify(document)), document.accountId, document.draftId);
   const dir = folder(data.accountId, data.draftId); initialize(dir);
   for (const entry of data.images) {
     if (entry.asset.uri.startsWith("file:") || entry.asset.uri.startsWith("content:")) {
       const source = new File(entry.asset.uri);
       if (!source.exists) {
         if (!entry.media || Date.parse(entry.media.expiresAt) <= Date.now()) throw new Error("Local draft image unavailable");
         continue;
       }
       if (!source.uri.startsWith(dir.uri.replace(/\/+$/, "") + "/")) {
         const key = dir.uri + "|" + source.uri;
         let target = copies.has(key) ? new File(copies.get(key)!) : null;
         if (!target?.exists) { target = new File(dir, "image-" + randomUUID() + ".bin"); source.copy(target); copies.set(key,target.uri); }
         entry.asset = { ...entry.asset, uri: target.uri };
       }
     }
   }
   const old = snapshots(dir);
   const revision = old.length ? Number(old.at(-1)!.name.slice(6,18))+1 : 1;
   const next = new File(dir,"pending-"+randomUUID()+".json");
   next.create(); await next.write(JSON.stringify(data));
   // Publish a new immutable checkpoint; never overwrite/delete the last good manifest first.
   next.move(new File(dir,"draft-"+String(revision).padStart(12,"0")+".json"));
   for(const previous of old) { try { previous.delete(); } catch { /* Newest manifest remains authoritative. */ } }
 },
 async remove(accountId, draftId) { const dir = folder(accountId, draftId); if (dir.exists) dir.delete(); },
 async clearAccount(accountId) { const dir = account(accountId); if (dir.exists) dir.delete(); },
 };
}
