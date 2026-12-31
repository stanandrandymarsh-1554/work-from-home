import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';
// `npm run build` makes the site for Cloudflare. `npm run build:single` packs everything into one HTML file.
export default defineConfig(({mode})=>mode==='single'
  ?{plugins:[viteSingleFile()],publicDir:false,build:{outDir:'dist-single',assetsInlineLimit:1e8,chunkSizeWarningLimit:2e4}}
  :{build:{assetsInlineLimit:0,chunkSizeWarningLimit:4000}});
