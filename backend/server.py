from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import socketio
import random
import string

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
JWT_SECRET = os.environ.get('JWT_SECRET', 'classroom-forum-secret-key-2024')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

# Socket.IO setup
sio = socketio.AsyncServer(async_mode='asgi', cors_allowed_origins='*')

# FastAPI app
app = FastAPI(title="Classroom Discussion Forum API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ==================== MODELS ====================

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str = Field(..., pattern="^(teacher|student)$")

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: str
    name: str
    role: str
    avatar_url: Optional[str] = None
    created_at: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class ClassroomCreate(BaseModel):
    name: str
    subject: str
    description: Optional[str] = ""

class ClassroomResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    name: str
    subject: str
    description: str
    invite_code: str
    teacher_id: str
    teacher_name: str
    member_count: int
    created_at: str

class JoinClassroom(BaseModel):
    invite_code: str

class TopicCreate(BaseModel):
    title: str
    content: str
    is_pinned: bool = False

class TopicResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    classroom_id: str
    title: str
    content: str
    author_id: str
    author_name: str
    author_role: str
    is_pinned: bool
    reply_count: int
    upvote_count: int
    created_at: str
    updated_at: str

class MessageCreate(BaseModel):
    content: str
    parent_id: Optional[str] = None

class MessageResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    topic_id: str
    content: str
    author_id: str
    author_name: str
    author_role: str
    parent_id: Optional[str]
    upvotes: List[str]
    upvote_count: int
    created_at: str
    updated_at: str
    replies: List["MessageResponse"] = []

class MessageUpdate(BaseModel):
    content: str

class NotificationResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    user_id: str
    type: str
    message: str
    link: Optional[str]
    is_read: bool
    created_at: str

# ==================== HELPERS ====================

def generate_invite_code():
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())

def create_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ==================== AUTH ENDPOINTS ====================

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = str(uuid.uuid4())
    user = {
        "id": user_id,
        "email": user_data.email,
        "password": hash_password(user_data.password),
        "name": user_data.name,
        "role": user_data.role,
        "avatar_url": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user)
    
    token = create_token(user_id, user_data.role)
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user_id,
            email=user_data.email,
            name=user_data.name,
            role=user_data.role,
            avatar_url=None,
            created_at=user["created_at"]
        )
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user["id"], user["role"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user["id"],
            email=user["email"],
            name=user["name"],
            role=user["role"],
            avatar_url=user.get("avatar_url"),
            created_at=user["created_at"]
        )
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user=Depends(get_current_user)):
    return UserResponse(**user)

# ==================== CLASSROOM ENDPOINTS ====================

@api_router.post("/classrooms", response_model=ClassroomResponse)
async def create_classroom(data: ClassroomCreate, user=Depends(get_current_user)):
    if user["role"] != "teacher":
        raise HTTPException(status_code=403, detail="Only teachers can create classrooms")
    
    classroom_id = str(uuid.uuid4())
    invite_code = generate_invite_code()
    
    # Ensure unique invite code
    while await db.classrooms.find_one({"invite_code": invite_code}):
        invite_code = generate_invite_code()
    
    classroom = {
        "id": classroom_id,
        "name": data.name,
        "subject": data.subject,
        "description": data.description or "",
        "invite_code": invite_code,
        "teacher_id": user["id"],
        "teacher_name": user["name"],
        "members": [user["id"]],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.classrooms.insert_one(classroom)
    
    return ClassroomResponse(
        id=classroom_id,
        name=data.name,
        subject=data.subject,
        description=data.description or "",
        invite_code=invite_code,
        teacher_id=user["id"],
        teacher_name=user["name"],
        member_count=1,
        created_at=classroom["created_at"]
    )

@api_router.get("/classrooms", response_model=List[ClassroomResponse])
async def get_classrooms(user=Depends(get_current_user)):
    classrooms = await db.classrooms.find(
        {"members": user["id"]},
        {"_id": 0}
    ).to_list(100)
    
    return [ClassroomResponse(
        id=c["id"],
        name=c["name"],
        subject=c["subject"],
        description=c["description"],
        invite_code=c["invite_code"],
        teacher_id=c["teacher_id"],
        teacher_name=c["teacher_name"],
        member_count=len(c["members"]),
        created_at=c["created_at"]
    ) for c in classrooms]

@api_router.get("/classrooms/{classroom_id}", response_model=ClassroomResponse)
async def get_classroom(classroom_id: str, user=Depends(get_current_user)):
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if user["id"] not in classroom["members"]:
        raise HTTPException(status_code=403, detail="Not a member of this classroom")
    
    return ClassroomResponse(
        id=classroom["id"],
        name=classroom["name"],
        subject=classroom["subject"],
        description=classroom["description"],
        invite_code=classroom["invite_code"],
        teacher_id=classroom["teacher_id"],
        teacher_name=classroom["teacher_name"],
        member_count=len(classroom["members"]),
        created_at=classroom["created_at"]
    )

@api_router.post("/classrooms/join", response_model=ClassroomResponse)
async def join_classroom(data: JoinClassroom, user=Depends(get_current_user)):
    classroom = await db.classrooms.find_one({"invite_code": data.invite_code.upper()}, {"_id": 0})
    if not classroom:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    
    if user["id"] in classroom["members"]:
        raise HTTPException(status_code=400, detail="Already a member of this classroom")
    
    await db.classrooms.update_one(
        {"id": classroom["id"]},
        {"$push": {"members": user["id"]}}
    )
    
    # Create notification for teacher
    notification = {
        "id": str(uuid.uuid4()),
        "user_id": classroom["teacher_id"],
        "type": "member_joined",
        "message": f"{user['name']} joined {classroom['name']}",
        "link": f"/classroom/{classroom['id']}",
        "is_read": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.notifications.insert_one(notification)
    
    # Emit socket event
    await sio.emit('member_joined', {
        "classroom_id": classroom["id"],
        "user_name": user["name"]
    }, room=classroom["id"])
    
    return ClassroomResponse(
        id=classroom["id"],
        name=classroom["name"],
        subject=classroom["subject"],
        description=classroom["description"],
        invite_code=classroom["invite_code"],
        teacher_id=classroom["teacher_id"],
        teacher_name=classroom["teacher_name"],
        member_count=len(classroom["members"]) + 1,
        created_at=classroom["created_at"]
    )

@api_router.get("/classrooms/{classroom_id}/members")
async def get_classroom_members(classroom_id: str, user=Depends(get_current_user)):
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if user["id"] not in classroom["members"]:
        raise HTTPException(status_code=403, detail="Not a member")
    
    members = await db.users.find(
        {"id": {"$in": classroom["members"]}},
        {"_id": 0, "password": 0}
    ).to_list(100)
    
    return members

@api_router.get("/classrooms/{classroom_id}/analytics")
async def get_classroom_analytics(classroom_id: str, user=Depends(get_current_user)):
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if user["role"] != "teacher" or classroom["teacher_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the classroom teacher can view analytics")
    
    # Get topic count
    topic_count = await db.topics.count_documents({"classroom_id": classroom_id})
    
    # Get message count
    message_count = await db.messages.count_documents({"classroom_id": classroom_id})
    
    # Get participation by member
    pipeline = [
        {"$match": {"classroom_id": classroom_id}},
        {"$group": {"_id": "$author_id", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 10}
    ]
    participation = await db.messages.aggregate(pipeline).to_list(10)
    
    # Get user names for participation
    user_ids = [p["_id"] for p in participation]
    users = await db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "id": 1, "name": 1}).to_list(100)
    user_map = {u["id"]: u["name"] for u in users}
    
    participation_data = [
        {"user_id": p["_id"], "name": user_map.get(p["_id"], "Unknown"), "message_count": p["count"]}
        for p in participation
    ]
    
    return {
        "member_count": len(classroom["members"]),
        "topic_count": topic_count,
        "message_count": message_count,
        "participation": participation_data
    }

# ==================== TOPIC ENDPOINTS ====================

@api_router.post("/classrooms/{classroom_id}/topics", response_model=TopicResponse)
async def create_topic(classroom_id: str, data: TopicCreate, user=Depends(get_current_user)):
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if user["id"] not in classroom["members"]:
        raise HTTPException(status_code=403, detail="Not a member")
    
    # Only teachers can pin
    is_pinned = data.is_pinned if user["role"] == "teacher" else False
    
    topic_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    topic = {
        "id": topic_id,
        "classroom_id": classroom_id,
        "title": data.title,
        "content": data.content,
        "author_id": user["id"],
        "author_name": user["name"],
        "author_role": user["role"],
        "is_pinned": is_pinned,
        "reply_count": 0,
        "upvote_count": 0,
        "upvotes": [],
        "created_at": now,
        "updated_at": now
    }
    await db.topics.insert_one(topic)
    
    # Create notifications for classroom members
    for member_id in classroom["members"]:
        if member_id != user["id"]:
            notification = {
                "id": str(uuid.uuid4()),
                "user_id": member_id,
                "type": "new_topic",
                "message": f"{user['name']} created a new topic: {data.title[:50]}",
                "link": f"/classroom/{classroom_id}/topic/{topic_id}",
                "is_read": False,
                "created_at": now
            }
            await db.notifications.insert_one(notification)
    
    # Emit socket event
    await sio.emit('new_topic', {
        "classroom_id": classroom_id,
        "topic": topic
    }, room=classroom_id)
    
    return TopicResponse(**topic)

@api_router.get("/classrooms/{classroom_id}/topics", response_model=List[TopicResponse])
async def get_topics(
    classroom_id: str,
    user=Depends(get_current_user),
    search: Optional[str] = None,
    sort: str = Query("recent", pattern="^(recent|active|upvoted)$")
):
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if user["id"] not in classroom["members"]:
        raise HTTPException(status_code=403, detail="Not a member")
    
    query = {"classroom_id": classroom_id}
    if search:
        query["$or"] = [
            {"title": {"$regex": search, "$options": "i"}},
            {"content": {"$regex": search, "$options": "i"}}
        ]
    
    sort_order = {"created_at": -1}
    if sort == "active":
        sort_order = {"reply_count": -1, "created_at": -1}
    elif sort == "upvoted":
        sort_order = {"upvote_count": -1, "created_at": -1}
    
    topics = await db.topics.find(query, {"_id": 0}).sort(list(sort_order.items())).to_list(100)
    
    # Sort pinned first
    pinned = [t for t in topics if t.get("is_pinned")]
    unpinned = [t for t in topics if not t.get("is_pinned")]
    
    return [TopicResponse(**t) for t in pinned + unpinned]

@api_router.get("/classrooms/{classroom_id}/topics/{topic_id}", response_model=TopicResponse)
async def get_topic(classroom_id: str, topic_id: str, user=Depends(get_current_user)):
    topic = await db.topics.find_one({"id": topic_id, "classroom_id": classroom_id}, {"_id": 0})
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    if user["id"] not in classroom["members"]:
        raise HTTPException(status_code=403, detail="Not a member")
    
    return TopicResponse(**topic)

@api_router.put("/classrooms/{classroom_id}/topics/{topic_id}/pin")
async def toggle_pin_topic(classroom_id: str, topic_id: str, user=Depends(get_current_user)):
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    if not classroom:
        raise HTTPException(status_code=404, detail="Classroom not found")
    if user["role"] != "teacher" or classroom["teacher_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only teachers can pin topics")
    
    topic = await db.topics.find_one({"id": topic_id}, {"_id": 0})
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    
    new_pinned = not topic.get("is_pinned", False)
    await db.topics.update_one({"id": topic_id}, {"$set": {"is_pinned": new_pinned}})
    
    return {"is_pinned": new_pinned}

@api_router.delete("/classrooms/{classroom_id}/topics/{topic_id}")
async def delete_topic(classroom_id: str, topic_id: str, user=Depends(get_current_user)):
    topic = await db.topics.find_one({"id": topic_id}, {"_id": 0})
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    
    classroom = await db.classrooms.find_one({"id": classroom_id}, {"_id": 0})
    is_teacher = user["role"] == "teacher" and classroom["teacher_id"] == user["id"]
    is_author = topic["author_id"] == user["id"]
    
    if not (is_teacher or is_author):
        raise HTTPException(status_code=403, detail="Not authorized to delete this topic")
    
    await db.topics.delete_one({"id": topic_id})
    await db.messages.delete_many({"topic_id": topic_id})
    
    return {"deleted": True}

# ==================== MESSAGE ENDPOINTS ====================

@api_router.post("/topics/{topic_id}/messages", response_model=MessageResponse)
async def create_message(topic_id: str, data: MessageCreate, user=Depends(get_current_user)):
    topic = await db.topics.find_one({"id": topic_id}, {"_id": 0})
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    
    classroom = await db.classrooms.find_one({"id": topic["classroom_id"]}, {"_id": 0})
    if user["id"] not in classroom["members"]:
        raise HTTPException(status_code=403, detail="Not a member")
    
    message_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    message = {
        "id": message_id,
        "topic_id": topic_id,
        "classroom_id": topic["classroom_id"],
        "content": data.content,
        "author_id": user["id"],
        "author_name": user["name"],
        "author_role": user["role"],
        "parent_id": data.parent_id,
        "upvotes": [],
        "upvote_count": 0,
        "created_at": now,
        "updated_at": now
    }
    await db.messages.insert_one(message)
    
    # Update topic reply count
    await db.topics.update_one({"id": topic_id}, {"$inc": {"reply_count": 1}})
    
    # Create notification for topic author if replying
    if topic["author_id"] != user["id"]:
        notification = {
            "id": str(uuid.uuid4()),
            "user_id": topic["author_id"],
            "type": "new_reply",
            "message": f"{user['name']} replied to your topic",
            "link": f"/classroom/{topic['classroom_id']}/topic/{topic_id}",
            "is_read": False,
            "created_at": now
        }
        await db.notifications.insert_one(notification)
    
    # If replying to a message, notify that author too
    if data.parent_id:
        parent = await db.messages.find_one({"id": data.parent_id}, {"_id": 0})
        if parent and parent["author_id"] != user["id"]:
            notification = {
                "id": str(uuid.uuid4()),
                "user_id": parent["author_id"],
                "type": "new_reply",
                "message": f"{user['name']} replied to your message",
                "link": f"/classroom/{topic['classroom_id']}/topic/{topic_id}",
                "is_read": False,
                "created_at": now
            }
            await db.notifications.insert_one(notification)
    
    # Emit socket event
    await sio.emit('new_message', {
        "topic_id": topic_id,
        "message": message
    }, room=topic["classroom_id"])
    
    return MessageResponse(**message, replies=[])

@api_router.get("/topics/{topic_id}/messages", response_model=List[MessageResponse])
async def get_messages(topic_id: str, user=Depends(get_current_user)):
    topic = await db.topics.find_one({"id": topic_id}, {"_id": 0})
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    
    classroom = await db.classrooms.find_one({"id": topic["classroom_id"]}, {"_id": 0})
    if user["id"] not in classroom["members"]:
        raise HTTPException(status_code=403, detail="Not a member")
    
    messages = await db.messages.find({"topic_id": topic_id}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    
    # Build nested structure
    message_map = {m["id"]: {**m, "replies": []} for m in messages}
    root_messages = []
    
    for msg in messages:
        if msg["parent_id"] and msg["parent_id"] in message_map:
            message_map[msg["parent_id"]]["replies"].append(message_map[msg["id"]])
        elif not msg["parent_id"]:
            root_messages.append(message_map[msg["id"]])
    
    return [MessageResponse(**m) for m in root_messages]

@api_router.put("/messages/{message_id}", response_model=MessageResponse)
async def update_message(message_id: str, data: MessageUpdate, user=Depends(get_current_user)):
    message = await db.messages.find_one({"id": message_id}, {"_id": 0})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    if message["author_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    now = datetime.now(timezone.utc).isoformat()
    await db.messages.update_one(
        {"id": message_id},
        {"$set": {"content": data.content, "updated_at": now}}
    )
    
    message["content"] = data.content
    message["updated_at"] = now
    
    return MessageResponse(**message, replies=[])

@api_router.delete("/messages/{message_id}")
async def delete_message(message_id: str, user=Depends(get_current_user)):
    message = await db.messages.find_one({"id": message_id}, {"_id": 0})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    classroom = await db.classrooms.find_one({"id": message["classroom_id"]}, {"_id": 0})
    is_teacher = user["role"] == "teacher" and classroom["teacher_id"] == user["id"]
    is_author = message["author_id"] == user["id"]
    
    if not (is_teacher or is_author):
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Delete message and all replies
    await db.messages.delete_many({"$or": [{"id": message_id}, {"parent_id": message_id}]})
    await db.topics.update_one({"id": message["topic_id"]}, {"$inc": {"reply_count": -1}})
    
    return {"deleted": True}

@api_router.post("/messages/{message_id}/upvote")
async def toggle_upvote(message_id: str, user=Depends(get_current_user)):
    message = await db.messages.find_one({"id": message_id}, {"_id": 0})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    upvotes = message.get("upvotes", [])
    if user["id"] in upvotes:
        upvotes.remove(user["id"])
    else:
        upvotes.append(user["id"])
    
    await db.messages.update_one(
        {"id": message_id},
        {"$set": {"upvotes": upvotes, "upvote_count": len(upvotes)}}
    )
    
    # Emit socket event
    classroom = await db.classrooms.find_one({"id": message["classroom_id"]}, {"_id": 0})
    await sio.emit('upvote_update', {
        "message_id": message_id,
        "upvotes": upvotes,
        "upvote_count": len(upvotes)
    }, room=message["classroom_id"])
    
    return {"upvotes": upvotes, "upvote_count": len(upvotes)}

# ==================== NOTIFICATION ENDPOINTS ====================

@api_router.get("/notifications", response_model=List[NotificationResponse])
async def get_notifications(user=Depends(get_current_user)):
    notifications = await db.notifications.find(
        {"user_id": user["id"]},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    return [NotificationResponse(**n) for n in notifications]

@api_router.get("/notifications/unread-count")
async def get_unread_count(user=Depends(get_current_user)):
    count = await db.notifications.count_documents({"user_id": user["id"], "is_read": False})
    return {"count": count}

@api_router.put("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, user=Depends(get_current_user)):
    await db.notifications.update_one(
        {"id": notification_id, "user_id": user["id"]},
        {"$set": {"is_read": True}}
    )
    return {"marked_read": True}

@api_router.put("/notifications/read-all")
async def mark_all_read(user=Depends(get_current_user)):
    await db.notifications.update_many(
        {"user_id": user["id"]},
        {"$set": {"is_read": True}}
    )
    return {"marked_all_read": True}

# ==================== SOCKET.IO EVENTS ====================

# Track online users per classroom
online_users = {}  # {classroom_id: {user_id: {name, role, sid}}}
typing_users = {}  # {classroom_id: {topic_id: [user_names]}}

@sio.event
async def connect(sid, environ):
    logger.info(f"Client connected: {sid}")

@sio.event
async def disconnect(sid):
    logger.info(f"Client disconnected: {sid}")
    # Remove from all classrooms
    for classroom_id in list(online_users.keys()):
        for user_id in list(online_users[classroom_id].keys()):
            if online_users[classroom_id][user_id].get("sid") == sid:
                user_name = online_users[classroom_id][user_id]["name"]
                del online_users[classroom_id][user_id]
                await sio.emit('user_left', {
                    "user_id": user_id,
                    "user_name": user_name,
                    "online_count": len(online_users[classroom_id])
                }, room=classroom_id)

@sio.event
async def join_classroom(sid, data):
    classroom_id = data.get("classroom_id")
    user_id = data.get("user_id")
    user_name = data.get("user_name")
    user_role = data.get("user_role")
    
    if not classroom_id or not user_id:
        return
    
    await sio.enter_room(sid, classroom_id)
    
    if classroom_id not in online_users:
        online_users[classroom_id] = {}
    
    online_users[classroom_id][user_id] = {
        "name": user_name,
        "role": user_role,
        "sid": sid
    }
    
    await sio.emit('user_joined', {
        "user_id": user_id,
        "user_name": user_name,
        "user_role": user_role,
        "online_users": list(online_users[classroom_id].values()),
        "online_count": len(online_users[classroom_id])
    }, room=classroom_id)

@sio.event
async def leave_classroom(sid, data):
    classroom_id = data.get("classroom_id")
    user_id = data.get("user_id")
    
    if classroom_id in online_users and user_id in online_users[classroom_id]:
        user_name = online_users[classroom_id][user_id]["name"]
        del online_users[classroom_id][user_id]
        await sio.leave_room(sid, classroom_id)
        await sio.emit('user_left', {
            "user_id": user_id,
            "user_name": user_name,
            "online_count": len(online_users[classroom_id])
        }, room=classroom_id)

@sio.event
async def typing_start(sid, data):
    classroom_id = data.get("classroom_id")
    topic_id = data.get("topic_id")
    user_name = data.get("user_name")
    
    if classroom_id not in typing_users:
        typing_users[classroom_id] = {}
    if topic_id not in typing_users[classroom_id]:
        typing_users[classroom_id][topic_id] = []
    
    if user_name not in typing_users[classroom_id][topic_id]:
        typing_users[classroom_id][topic_id].append(user_name)
    
    await sio.emit('typing_update', {
        "topic_id": topic_id,
        "typing_users": typing_users[classroom_id][topic_id]
    }, room=classroom_id)

@sio.event
async def typing_stop(sid, data):
    classroom_id = data.get("classroom_id")
    topic_id = data.get("topic_id")
    user_name = data.get("user_name")
    
    if classroom_id in typing_users and topic_id in typing_users[classroom_id]:
        if user_name in typing_users[classroom_id][topic_id]:
            typing_users[classroom_id][topic_id].remove(user_name)
        
        await sio.emit('typing_update', {
            "topic_id": topic_id,
            "typing_users": typing_users[classroom_id][topic_id]
        }, room=classroom_id)

# ==================== APP SETUP ====================

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create combined ASGI app with Socket.IO
socket_app = socketio.ASGIApp(sio, app)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

# For uvicorn to use
app = socket_app
