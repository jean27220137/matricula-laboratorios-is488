import { create } from 'zustand';

interface SlotState {
  slots: Record<number, number>;
  setSlots: (groupId: number, available: number) => void;
  getSlots: (groupId: number) => number | undefined;
}

export const useSlotStore = create<SlotState>((set, get) => ({
  slots: {},
  setSlots: (groupId, available) =>
    set(state => ({ slots: { ...state.slots, [groupId]: available } })),
  getSlots: (groupId) => get().slots[groupId],
}));
