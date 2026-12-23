import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
const testApi=process.env.ZIPDROP_TEST_BUILD==='1'?'http://127.0.0.1:18765':undefined;
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()], define: { __ZIPDROP_API__: JSON.stringify(testApi||'https://api.getzipdrop.com') } }),
  manifest: {
    name: 'ZipDrop', description: 'Share, convert and compress files with ZipDrop.',
    permissions: ['storage', 'downloads', 'contextMenus', 'sidePanel', 'scripting', 'activeTab', 'offscreen'],
    host_permissions: testApi?['http://127.0.0.1/*']:['https://api.getzipdrop.com/*'],
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    icons: {16:'icons/16.png',32:'icons/32.png',48:'icons/48.png',128:'icons/128.png'},
    action: {default_title:'ZipDrop'},
  },
});

