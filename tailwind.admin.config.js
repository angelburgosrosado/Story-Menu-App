/** For admin.css, which only the admin pages load */
export default {
  content: ['./AdminApp.tsx', './AdminPromptSandbox.tsx', './components/admin/*.tsx'],
  // The colors of the numbers at the top are put together while the page runs, so they cannot be found in the code
  safelist: ['blue', 'indigo', 'emerald', 'purple'].flatMap(color => [`bg-${color}-50`, `border-${color}-100`, `border-${color}-200`, `text-${color}-600`]),
};
