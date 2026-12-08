/**
 * Saves one field (dotted paths allowed, e.g. `frontpage.heading`) on a document.
 * Firestore is imported on demand, so public pages do not load it before the owner edits.
 */
export async function saveField(collectionName: string, id: string, field: string, value: unknown) {
	const [{ doc, updateDoc }, { getDb }] = await Promise.all([import('firebase/firestore'), import('./firebase/client')]);
	await updateDoc(doc(getDb(), collectionName, id), { [field]: value });
}
