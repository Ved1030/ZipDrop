import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
const testApi=process.env.ZIPDROP_TEST_BUILD==='1'?'http://127.0.0.1:18765':undefined;
// OAuth client IDs are public identifiers. The website uses a separate client.
const driveClientId=process.env.ZIPDROP_GOOGLE_DRIVE_EXTENSION_CLIENT_ID?.trim() ||
  '963455560127-o0p8frpo0uakpd3nlr06tot89pddhgt1.apps.googleusercontent.com';
const publicKey=process.env.ZIPDROP_EXTENSION_PUBLIC_KEY?.trim();
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()], define: { __ZIPDROP_API__: JSON.stringify(testApi||'https://api.getzipdrop.com'), __ZIPDROP_DRIVE_CONFIGURED__: JSON.stringify(Boolean(driveClientId)) } }),
  manifest: {
    name: 'ZipDrop', description: 'Share, convert and compress files with ZipDrop.',
    ...(publicKey?{key:publicKey}:{}),
    permissions: ['storage', 'downloads', 'contextMenus', 'sidePanel', 'scripting', 'activeTab', 'offscreen', 'identity'],
    host_permissions: [...(testApi?['http://127.0.0.1/*']:['https://api.getzipdrop.com/*']), 'https://www.googleapis.com/*'],
    externally_connectable: { matches: ['https://www.getzipdrop.com/*'] },
    ...(driveClientId?{oauth2:{client_id:driveClientId,scopes:['https://www.googleapis.com/auth/drive.file']}}:{}),
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    web_accessible_resources: [{resources:['icons/32.png'],matches:['https://*/*','http://*/*']}],
    icons: {16:'icons/16.png',32:'icons/32.png',48:'icons/48.png',128:'icons/128.png'},
    action: {default_title:'ZipDrop'},
  },
});

