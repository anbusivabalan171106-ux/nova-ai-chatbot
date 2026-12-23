import sqlite3
import os

DATABASE = os.path.join(
    os.path.dirname(__file__),
    "nova_ai.db"
)


def get_connection():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def init_db():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS chats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL DEFAULT 'New Chat',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chat_id INTEGER NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (chat_id)
            REFERENCES chats(id)
            ON DELETE CASCADE
        )
    """)

    connection.commit()
    connection.close()


def create_chat(title="New Chat"):
    connection = get_connection()
    cursor = connection.execute(
        "INSERT INTO chats (title) VALUES (?)",
        (title,)
    )
    chat_id = cursor.lastrowid
    connection.commit()
    connection.close()
    return chat_id


def save_message(chat_id, role, content):
    connection = get_connection()
    connection.execute(
        "INSERT INTO messages (chat_id, role, content) VALUES (?, ?, ?)",
        (chat_id, role, content)
    )
    connection.execute(
        "UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        (chat_id,)
    )
    connection.commit()
    connection.close()


def get_all_chats():
    connection = get_connection()
    chats = connection.execute(
        "SELECT * FROM chats ORDER BY updated_at DESC"
    ).fetchall()
    connection.close()
    return [dict(chat) for chat in chats]


def get_chat_messages(chat_id):
    connection = get_connection()
    messages = connection.execute(
        "SELECT * FROM messages WHERE chat_id = ? ORDER BY id ASC",
        (chat_id,)
    ).fetchall()
    connection.close()
    return [dict(message) for message in messages]


def rename_chat(chat_id, title):
    connection = get_connection()
    cursor = connection.execute(
        "UPDATE chats SET title = ? WHERE id = ?",
        (title, chat_id)
    )
    connection.commit()
    updated = cursor.rowcount > 0
    connection.close()
    return updated


def delete_chat(chat_id):
    connection = get_connection()
    cursor = connection.execute(
        "DELETE FROM chats WHERE id = ?",
        (chat_id,)
    )
    connection.commit()
    deleted = cursor.rowcount > 0
    connection.close()
    return deleted