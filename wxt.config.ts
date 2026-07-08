import { defineConfig } from 'wxt';

export default defineConfig({
    imports: false,
    manifest: {
        name: 'Auto Pan by Window Position',
        description: '__MSG_appDesc__',
        default_locale: 'en',
        permissions: ['storage', 'system.display'],
        options_ui: {
            // The popup entrypoint doubles as the options page.
            page: 'popup.html',
            open_in_tab: true,
        },
    },
    zip: {
        // Keep the historical release asset name: auto-pan-<version>.zip
        artifactTemplate: '{{name}}-{{version}}.zip',
    },
});
