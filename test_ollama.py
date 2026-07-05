import ollama
r = ollama.chat(model="gemma4-rag", messages=[{"role": "user", "content": "Say hi in 5 words."}])
print(r.message.content)
