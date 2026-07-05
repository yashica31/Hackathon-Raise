import ollama
r = ollama.chat(model="gemma3:4b", messages=[{"role": "user", "content": "Say hi in 5 words."}])
print(r.message.content)
