import Monacozen from 'monacozen'
import {useState} from 'react'

export const CodeEditor = () => {
  const [text, setText] = useState('')
  return <Monacozen language='typescript' value={text} onChange={value => setText(value ?? '')} />
}
