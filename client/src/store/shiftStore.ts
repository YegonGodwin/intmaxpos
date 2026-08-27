import { create } from 'zustand';
import api from '@/lib/api';
import type { Shift, XReport, ZReport } from '@/types';

interface ShiftState {
  currentShift: Shift | null;
  xReport: XReport | null;
  isActive: boolean;
  loading: boolean;
  error: string | null;

  fetchCurrentShift: (branchId?: string) => Promise<void>;
  openShift: (openingFloat: number, notes?: string, branchId?: string) => Promise<Shift>;
  recordCashMovement: (type: 'cash_in' | 'cash_out', amount: number, reason: string) => Promise<void>;
  closeShift: (actualCash: number, notes?: string) => Promise<ZReport>;
  fetchXReport: (shiftId: string) => Promise<XReport>;
  clearShift: () => void;
}

export const useShiftStore = create<ShiftState>((set, get) => ({
  currentShift: null,
  xReport: null,
  isActive: false,
  loading: false,
  error: null,

  fetchCurrentShift: async (branchId?: string) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.get('/shifts/current', {
        params: branchId ? { branchId } : undefined
      });
      set({
        currentShift: data.shift || null,
        xReport: data.xReport || null,
        isActive: !!data.active,
        loading: false
      });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to fetch active shift';
      set({ loading: false, error: msg });
    }
  },

  openShift: async (openingFloat: number, notes?: string, branchId?: string) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.post<Shift>('/shifts/open', {
        openingFloat,
        notes,
        branchId
      });
      set({
        currentShift: data,
        isActive: true,
        loading: false
      });
      // Refresh current shift to populate initial XReport structure
      await get().fetchCurrentShift(branchId);
      return data;
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to open shift';
      set({ loading: false, error: msg });
      throw new Error(msg);
    }
  },

  recordCashMovement: async (type: 'cash_in' | 'cash_out', amount: number, reason: string) => {
    set({ loading: true, error: null });
    try {
      await api.post('/shifts/movement', {
        type,
        amount,
        reason,
        shiftId: get().currentShift?.id
      });
      set({ loading: false });
      await get().fetchCurrentShift(get().currentShift?.branchId);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to record cash movement';
      set({ loading: false, error: msg });
      throw new Error(msg);
    }
  },

  closeShift: async (actualCash: number, notes?: string) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.post<{ zReport: ZReport; shift: Shift }>('/shifts/close', {
        actualCash,
        notes,
        shiftId: get().currentShift?.id
      });
      set({
        currentShift: null,
        xReport: null,
        isActive: false,
        loading: false
      });
      return data.zReport;
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to close shift';
      set({ loading: false, error: msg });
      throw new Error(msg);
    }
  },

  fetchXReport: async (shiftId: string) => {
    const { data } = await api.get<XReport>(`/shifts/${shiftId}/x-report`);
    set({ xReport: data });
    return data;
  },

  clearShift: () => {
    set({ currentShift: null, xReport: null, isActive: false, error: null });
  }
}));
