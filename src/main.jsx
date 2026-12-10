import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './styles.css'
import './integrity.css'
import './usability.css'
import './analyst.css'
import './insights.css'
import App from './App.jsx'
import AuthPreview from './auth/AuthPreview.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {import.meta.env.VITE_CRM_AUTH_PREVIEW==='true'?<AuthPreview/>:<App/>}
  </React.StrictMode>,
)
