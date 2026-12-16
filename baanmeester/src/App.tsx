import { useCallback, useEffect, useRef, useState } from 'react'
import { TabBar } from './components/TabBar'
import { Toast } from './components/ui'
import { useAppData, useRoute } from './hooks'
import { Historie } from './screens/Historie'
import { Indeling } from './screens/Indeling'
import { Spelers } from './screens/Spelers'
import { Uitslagen } from './screens/Uitslagen'
import { Vanavond } from './screens/Vanavond'

export default function App() {
  const route = useRoute()
  const data = useAppData()
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const toast = useCallback((m: string) => {
    setMessage(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(null), 2400)
  }, [])

  useEffect(() => {
    // vraag om blijvende opslag, zodat de browser de gegevens niet opruimt
    void navigator.storage?.persist?.()
  }, [])

  return (
    <>
      {data &&
        (route === 'indeling' ? (
          <Indeling data={data} />
        ) : route === 'uitslagen' ? (
          <Uitslagen data={data} toast={toast} />
        ) : route === 'spelers' ? (
          <Spelers data={data} toast={toast} />
        ) : route === 'historie' ? (
          <Historie data={data} toast={toast} />
        ) : (
          <Vanavond data={data} toast={toast} />
        ))}
      <TabBar route={route} />
      <Toast message={message} />
    </>
  )
}
