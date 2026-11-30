import type { Booking, CampusRoom, Society, CampusLocation, SystemNotification, BookingStatus, User } from '../types';
import { backend, configurationMessage } from './client';

export interface ManagedProfile extends User { active: boolean }
interface Snapshot {
  user?: User;
  bookings: Booking[];
  rooms: CampusRoom[];
  societies: Society[];
  locations: CampusLocation[];
  notifications: SystemNotification[];
  profiles: ManagedProfile[];
}
let snapshot: Snapshot = { bookings: [], rooms: [], societies: [], locations: [], notifications: [], profiles: [] };
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());
export const subscribeToStorageChanges = (listener: () => void) => {
  listeners.add(listener); return () => { listeners.delete(listener); };
};
let generation = 0;
let loading: Promise<User> | undefined;
function report(error: unknown) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('campus:error', { detail: error instanceof Error ? error.message : 'Unable to save changes.' }));
}
async function mutate<T>(name: string, payload: Record<string, unknown>): Promise<T> {
  if (!backend) throw new Error(configurationMessage);
  try {
    const result = await backend.rpc(name, payload);
    if (loading) await loading.catch(() => undefined);
    await storageService.refresh().catch(report);
    return result as T;
  } catch (error) { report(error); throw error; }
}
export const storageService = {
  async refresh(): Promise<User> {
    if (!backend) throw new Error(configurationMessage);
    const version = generation;
    if (!loading) loading = (async () => {
      try {
        const data = await backend.rpc('campus_bootstrap') as Snapshot;
        if (version !== generation) throw new Error('The account session ended.');
        if (!data.user?.id) throw new Error('Your account profile is unavailable.');
        snapshot = data; notify(); return data.user;
      } finally { if (version === generation) loading = undefined; }
    })();
    return loading;
  },
  clear() {
    generation++;
    loading = undefined;
    snapshot = { bookings: [], rooms: [], societies: [], locations: [], notifications: [], profiles: [] }; notify();
  },
  getUser: () => snapshot.user,
  getLocations: (): CampusLocation[] => snapshot.locations,
  getRooms: (): CampusRoom[] => snapshot.rooms,
  getRoomsByLocation: (locationId: string) => snapshot.rooms.filter(room => room.locationId === locationId),
  getSocieties: (): Society[] => snapshot.societies,
  getBookings: (): Booking[] => snapshot.bookings,
  getBookingById: (id: string) => snapshot.bookings.find(booking => booking.id === id),
  getNotifications: (): SystemNotification[] => snapshot.notifications,
  getProfiles: (): ManagedProfile[] => snapshot.profiles,
  addRoom: (room: CampusRoom) => mutate<void>('campus_save_record', { kind: 'room', payload: room }),
  updateRoom: (room: CampusRoom) => mutate<void>('campus_save_record', { kind: 'room', payload: room }),
  addSociety: (society: Society) => mutate<void>('campus_save_record', { kind: 'society', payload: society }),
  updateSociety: (society: Society) => mutate<void>('campus_save_record', { kind: 'society', payload: society }),
  saveLocation: (location: CampusLocation) => mutate<void>('campus_save_record', { kind: 'location', payload: location }),
  saveProfile: (profile: ManagedProfile) => mutate<void>('campus_save_account', { account_id: profile.id, account_role: profile.role, account_society_id: profile.societyId || null, account_active: profile.active, approved_location_ids: profile.coordinatorLocationIds ?? [] }),
  addBooking: (booking: Omit<Booking, 'id' | 'submittedAt' | 'status'>) => mutate<Booking>('campus_submit_booking', { payload: booking }),
  updateBookingStatus: (id: string, status: BookingStatus, options?: { reviewerName?: string; rejectionReason?: string; approvalRemarks?: string }) =>
    mutate<Booking>('campus_decide_booking', { booking_id: id, new_status: status, reason: options?.rejectionReason || options?.approvalRemarks || '' }),
  markNotificationAsRead: (id: string) => mutate<void>('campus_mark_read', { notification_id: id }),
  markAllNotificationsAsRead: () => mutate<void>('campus_mark_read', { notification_id: null }),
  checkRoomAvailability(roomId: string, date: string, startTime: string, endTime: string, excludeBookingId?: string): { available: boolean; conflictingBooking?: Booking } {
    const room = snapshot.rooms.find(item => item.id === roomId);
    if (!room || room.status === 'Unavailable') return { available: false };
    const conflict = snapshot.bookings.find(b => b.roomId === roomId && b.date === date && b.id !== excludeBookingId &&
      (b.status === 'Pending' || b.status === 'Approved') && startTime < b.endTime && endTime > b.startTime);
    return { available: !conflict, conflictingBooking: conflict };
  },
};
