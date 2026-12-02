import { create } from 'zustand';

// App-wide light/dark theme. index.html applies the saved value before first
// paint; this store keeps React and the <html> class in sync after that.
// 'problemTheme' is the old key from when only the problem page had dark mode.
const readInitial = () => {
  try {
    const saved = localStorage.getItem('theme') ?? localStorage.getItem('problemTheme');
    return saved === 'dark';
  } catch {
    return false;
  }
};

const apply = (isDark) => {
  document.documentElement.classList.toggle('dark', isDark);
  try {
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  } catch {
    /* storage blocked */
  }
};

export const useThemeStore = create((set, get) => ({
  isDark: readInitial(),
  toggle: () => {
    const next = !get().isDark;
    apply(next);
    set({ isDark: next });
  },
}));
