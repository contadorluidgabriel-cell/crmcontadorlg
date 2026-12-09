import {defineConfig,devices} from '@playwright/test'
export default defineConfig({testDir:'./tests/auth',workers:2,retries:0,reporter:'list',use:{baseURL:'http://127.0.0.1:4174',locale:'pt-BR',...devices['Desktop Chrome']},webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4174 --strictPort',url:'http://127.0.0.1:4174',reuseExistingServer:false,timeout:30000}})
