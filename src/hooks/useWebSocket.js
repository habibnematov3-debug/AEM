import { useEffect, useRef, useState, useCallback } from 'react'

export function useWebSocket(currentUser) {
  const [socket, setSocket] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const [newNotifications, setNewNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const reconnectTimeoutRef = useRef(null)
  const maxReconnectAttempts = 5
  const reconnectDelay = 3000

  const connect = useCallback(() => {
    if (!currentUser?.id || socket?.readyState === WebSocket.OPEN) {
      return
    }

    const token = localStorage.getItem('aem-auth-token')
    if (!token) {
      console.warn('No auth token found for WebSocket connection')
      return
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const apiUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
    const host = apiUrl.replace(/^https?:\/\//, '')
    const wsUrl = `${protocol}//${host}/ws/notifications/?token=${token}`
    const ws = new WebSocket(wsUrl)

    ws.onopen = () => {
      console.log('WebSocket connected')
      setIsConnected(true)
      setSocket(ws)
      
      // Clear any pending reconnect timeout
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current)
        reconnectTimeoutRef.current = null
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        
        if (data.type === 'notification') {
          setNewNotifications(prev => [data.data, ...prev])
          
          // Show toast notification
          showToastNotification(data.data)
        } else if (data.type === 'unread_count') {
          setUnreadCount(data.count)
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error)
      }
    }

    ws.onclose = (event) => {
      console.log('WebSocket disconnected:', event.code, event.reason)
      setIsConnected(false)
      setSocket(null)

      // Attempt to reconnect if not a normal closure
      if (event.code !== 1000 && reconnectTimeoutRef.current === null) {
        reconnectTimeoutRef.current = setTimeout(() => {
          reconnectTimeoutRef.current = null
          connect()
        }, reconnectDelay)
      }
    }

    ws.onerror = (error) => {
      console.error('WebSocket error:', error)
      setIsConnected(false)
    }

    return ws
  }, [currentUser?.id, socket])

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
      reconnectTimeoutRef.current = null
    }
    
    if (socket) {
      socket.close()
      setSocket(null)
      setIsConnected(false)
    }
  }, [socket])

  const clearNewNotifications = useCallback(() => {
    setNewNotifications([])
  }, [])

  // Auto-connect when user changes
  useEffect(() => {
    if (currentUser?.id) {
      connect()
    } else {
      disconnect()
    }

    return () => {
      disconnect()
    }
  }, [currentUser?.id, connect, disconnect])

  return {
    isConnected,
    newNotifications,
    unreadCount,
    clearNewNotifications,
    connect,
    disconnect
  }
}

const TOAST_STYLE_ID = 'aem-toast-style'

// Only same-site paths such as "/events/12" are allowed as toast links.
function safeInternalPath(link) {
  if (typeof link !== 'string') return ''
  return /^\/(?!\/)[\w\-/?=&.%#]*$/.test(link) ? link : ''
}

// Notification text contains user-provided values (event titles, names), so
// it is always inserted as plain text, never as HTML.
function showToastNotification(notification) {
  const toast = document.createElement('div')
  toast.className = 'notification-toast'
  toast.setAttribute('role', 'status')

  const content = document.createElement('div')
  content.className = 'toast-content'

  const title = document.createElement('strong')
  title.textContent = notification?.title ?? ''
  content.appendChild(title)

  const message = document.createElement('p')
  message.textContent = notification?.message ?? ''
  content.appendChild(message)

  const link = safeInternalPath(notification?.link_url)
  if (link) {
    const view = document.createElement('button')
    view.type = 'button'
    view.textContent = 'View'
    view.addEventListener('click', () => {
      window.location.assign(link)
    })
    content.appendChild(view)
  }

  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'toast-close'
  close.setAttribute('aria-label', 'Close notification')
  close.textContent = '\u00d7'
  close.addEventListener('click', () => toast.remove())

  toast.appendChild(content)
  toast.appendChild(close)

  toast.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: white;
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    max-width: 350px;
    animation: slideIn 0.3s ease-out;
  `

  if (!document.getElementById(TOAST_STYLE_ID)) {
    const style = document.createElement('style')
    style.id = TOAST_STYLE_ID
    style.textContent = `
      @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
      }
    `
    document.head.appendChild(style)
  }

  document.body.appendChild(toast)

  setTimeout(() => {
    if (toast.parentElement) {
      toast.remove()
    }
  }, 5000)
}
