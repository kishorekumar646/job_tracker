"""
Author: Kishore Kumar
Free resume AI engine.

Everything works offline with the built-in rule-based engine (``analysis``, ``tailor``,
``cover_letter``, ``assistant``). When ``AI_BASE_URL``/``AI_MODEL`` point at a free
OpenAI-compatible model (for example a local Ollama), ``llm`` is used for prose such as
summaries, cover letters and chat replies, falling back to the rules on any error.
"""
