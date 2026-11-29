import { create } from 'zustand';

/**
 * Client-only UI state. Keep server data in TanStack Query, not here, and never
 * persist patient data to localStorage.
 */
type UiState = {
  /** Mobile navigation drawer. On md+ screens the sidebar is always visible. */
  mobileNavOpen: boolean;
  toggleMobileNav: () => void;
  setMobileNavOpen: (open: boolean) => void;
};

export const useUiStore = create<UiState>()((set) => ({
  mobileNavOpen: false,
  toggleMobileNav: () => set((state) => ({ mobileNavOpen: !state.mobileNavOpen })),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
}));
