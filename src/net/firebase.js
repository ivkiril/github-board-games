import { initializeApp } from 'firebase/app'
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth'
import {
  getFirestore,
  doc,
  collection,
  onSnapshot,
  getDoc,
  setDoc,
  deleteDoc,
  addDoc
} from 'firebase/firestore'

export function firebaseBackend(config) {
  const app = initializeApp(config)
  const auth = getAuth(app)
  const db = getFirestore(app)

  return {
    kind: 'firebase',
    async signIn() {
      if (auth.currentUser) return auth.currentUser.uid
      await new Promise((resolve) => {
        const stop = onAuthStateChanged(auth, (user) => {
          if (user) {
            stop()
            resolve()
          }
        })
        signInAnonymously(auth).catch(() => {})
      })
      return auth.currentUser.uid
    },
    async readRoom(roomId) {
      const snap = await getDoc(doc(db, 'rooms', roomId))
      return snap.exists() ? snap.data() : null
    },
    watchRoom(roomId, onChange) {
      return onSnapshot(doc(db, 'rooms', roomId), (snap) => onChange(snap.exists() ? snap.data() : null))
    },
    async createRoom(room, password) {
      if (!String(password || '').trim()) throw new Error('home.needPassword')
      await setDoc(doc(db, 'rooms', room.id), room)
    },
    async writeRoom(room) {
      await setDoc(doc(db, 'rooms', room.id), room)
    },
    async touchRoom(room) {
      await setDoc(doc(db, 'rooms', room.id), {
        players: room.players,
        hostId: room.hostId,
        hostSeenAt: room.hostSeenAt
      }, { merge: true })
    },
    watchPrivate(roomId, playerId, onChange) {
      return onSnapshot(doc(db, 'rooms', roomId, 'private', playerId), (snap) => {
        onChange(snap.exists() ? snap.data() : null)
      })
    },
    async writePrivate(roomId, playerId, data) {
      await setDoc(doc(db, 'rooms', roomId, 'private', playerId), data)
    },
    watchSecret(roomId, onChange) {
      return onSnapshot(doc(db, 'rooms', roomId, 'secrets', 'host'), (snap) => {
        onChange(snap.exists() ? snap.data() : null)
      })
    },
    async writeSecret(roomId, data) {
      await setDoc(doc(db, 'rooms', roomId, 'secrets', 'host'), data)
    },
    watchIntents(roomId, onChange) {
      return onSnapshot(collection(db, 'rooms', roomId, 'intents'), (snap) => {
        onChange(snap.docs.map((item) => ({ id: item.id, ...item.data() })))
      })
    },
    async addIntent(roomId, intent) {
      await addDoc(collection(db, 'rooms', roomId, 'intents'), intent)
    },
    async deleteIntent(roomId, intentId) {
      await deleteDoc(doc(db, 'rooms', roomId, 'intents', intentId))
    }
  }
}
