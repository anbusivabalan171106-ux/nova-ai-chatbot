
import os

from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai
from google.genai import types

from database import (
    init_db,
    create_chat,
    save_message,
    get_all_chats,
    get_chat_messages,
    rename_chat,
    delete_chat
)

# Load environment variables
load_dotenv()

app = Flask(__name__)

# Initialize SQLite database
init_db()

# Gemini API configuration
api_key = os.getenv("GEMINI_API_KEY")

client = genai.Client(api_key=api_key) if api_key else None

MODEL_NAME = "gemini-3.5-flash-lite"


# Home page
@app.route("/")
def home():
    return render_template("index.html")


# Send message to Gemini and save conversation
@app.route("/chat", methods=["POST"])
def chat():

    if not client:
        return jsonify({
            "error": "Gemini API key is missing. Check your .env file."
        }), 500

    try:
        data = request.get_json() or {}

        message = data.get("message", "").strip()
        history = data.get("history", [])
        chat_id = data.get("chat_id")

        if not message:
            return jsonify({
                "error": "Please enter a message."
            }), 400

        # Create a new chat if chat_id is not provided
        is_new_chat = not chat_id

        if is_new_chat:
            title = message[:40]
            chat_id = create_chat(title)
        else:
            # Check whether the chat exists
            existing_chats = get_all_chats()

            if not any(str(chat["id"]) == str(chat_id)
                       for chat in existing_chats):
                return jsonify({
                    "error": "Chat not found."
                }), 404

        # Save user message
        save_message(chat_id, "user", message)

        # Prepare conversation history for Gemini
        conversation = []

        for item in history[-10:]:
            role = item.get("role")
            content = item.get("content", "")

            if role in ["user", "assistant"] and content:
                conversation.append({
                    "role": "user" if role == "user" else "model",
                    "parts": [{"text": str(content)[:4000]}]
                })

        # Add current message
        conversation.append({
            "role": "user",
            "parts": [{"text": message}]
        })

        # Generate Gemini response
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=conversation,
            config=types.GenerateContentConfig(
                system_instruction=(
                    "You are Nova AI, a helpful and intelligent AI assistant. "
                    "Answer clearly and accurately. "
                    "Explain technical topics in simple English when needed."
                ),
                temperature=0.7,
                max_output_tokens=2048
            )
        )

        answer = response.text

        if not answer:
            raise ValueError("Gemini returned an empty response.")

        # Save assistant response
        save_message(chat_id, "assistant", answer)

        return jsonify({
            "reply": answer,
            "chat_id": chat_id
        })

    except Exception:
        app.logger.exception("Gemini response failed")

        return jsonify({
            "error": (
                "Gemini could not generate a response. "
                "Check your API key, model access and API usage."
            )
        }), 500


# Get all saved chats
@app.route("/api/chats", methods=["GET"])
def get_chats():

    chats = get_all_chats()

    return jsonify({
        "chats": chats
    })


# Open a previous chat
@app.route("/api/chats/<int:chat_id>", methods=["GET"])
def open_chat(chat_id):

    chats = get_all_chats()

    if not any(chat["id"] == chat_id for chat in chats):
        return jsonify({
            "error": "Chat not found."
        }), 404

    messages = get_chat_messages(chat_id)

    return jsonify({
        "chat_id": chat_id,
        "messages": messages
    })


# Rename an existing chat
@app.route("/api/chats/<int:chat_id>", methods=["PATCH"])
def update_chat(chat_id):

    data = request.get_json() or {}
    title = data.get("title", "").strip()

    if not title:
        return jsonify({
            "error": "Chat title cannot be empty."
        }), 400

    updated = rename_chat(chat_id, title[:100])

    if not updated:
        return jsonify({
            "error": "Chat not found."
        }), 404

    return jsonify({
        "success": True,
        "message": "Chat renamed successfully."
    })


# Delete a chat
@app.route("/api/chats/<int:chat_id>", methods=["DELETE"])
def remove_chat(chat_id):

    deleted = delete_chat(chat_id)

    if not deleted:
        return jsonify({
            "error": "Chat not found."
        }), 404

    return jsonify({
        "success": True,
        "message": "Chat deleted successfully."
    })


# Run Flask application
if __name__ == "__main__":
    app.run(debug=True)
