#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for Classroom Discussion Forum
Tests all authentication, classroom, topic, message, and notification endpoints
"""

import requests
import sys
import json
from datetime import datetime
import time

class ClassroomForumTester:
    def __init__(self, base_url="https://learnhub-675.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.teacher_token = None
        self.student_token = None
        self.teacher_user = None
        self.student_user = None
        self.classroom_id = None
        self.topic_id = None
        self.message_id = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []

    def log_test(self, name, success, details=""):
        """Log test results"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}")
        else:
            print(f"❌ {name} - {details}")
            self.failed_tests.append(f"{name}: {details}")

    def make_request(self, method, endpoint, data=None, token=None, expected_status=200):
        """Make HTTP request with proper headers"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=10)
            else:
                return False, f"Unsupported method: {method}"

            success = response.status_code == expected_status
            response_data = {}
            try:
                response_data = response.json()
            except:
                pass

            return success, response_data if success else f"Status {response.status_code}: {response.text[:200]}"

        except requests.exceptions.RequestException as e:
            return False, f"Request failed: {str(e)}"

    def test_teacher_registration(self):
        """Test teacher user registration"""
        timestamp = int(time.time())
        teacher_data = {
            "email": f"teacher{timestamp}@test.com",
            "password": "teacher123",
            "name": f"Test Teacher {timestamp}",
            "role": "teacher"
        }
        
        success, response = self.make_request('POST', 'auth/register', teacher_data, expected_status=200)
        if success and 'access_token' in response:
            self.teacher_token = response['access_token']
            self.teacher_user = response['user']
            self.log_test("Teacher Registration", True)
            return True
        else:
            self.log_test("Teacher Registration", False, str(response))
            return False

    def test_student_registration(self):
        """Test student user registration"""
        timestamp = int(time.time())
        student_data = {
            "email": f"student{timestamp}@test.com",
            "password": "student123",
            "name": f"Test Student {timestamp}",
            "role": "student"
        }
        
        success, response = self.make_request('POST', 'auth/register', student_data, expected_status=200)
        if success and 'access_token' in response:
            self.student_token = response['access_token']
            self.student_user = response['user']
            self.log_test("Student Registration", True)
            return True
        else:
            self.log_test("Student Registration", False, str(response))
            return False

    def test_login_valid_credentials(self):
        """Test login with valid credentials"""
        if not self.teacher_user:
            self.log_test("Login Valid Credentials", False, "No teacher user to test with")
            return False
            
        login_data = {
            "email": self.teacher_user['email'],
            "password": "teacher123"
        }
        
        success, response = self.make_request('POST', 'auth/login', login_data, expected_status=200)
        if success and 'access_token' in response:
            self.log_test("Login Valid Credentials", True)
            return True
        else:
            self.log_test("Login Valid Credentials", False, str(response))
            return False

    def test_login_invalid_credentials(self):
        """Test login with invalid credentials"""
        login_data = {
            "email": "invalid@test.com",
            "password": "wrongpassword"
        }
        
        success, response = self.make_request('POST', 'auth/login', login_data, expected_status=401)
        self.log_test("Login Invalid Credentials", success, str(response) if not success else "")

    def test_get_user_profile(self):
        """Test getting current user profile"""
        success, response = self.make_request('GET', 'auth/me', token=self.teacher_token, expected_status=200)
        if success and 'id' in response:
            self.log_test("Get User Profile", True)
            return True
        else:
            self.log_test("Get User Profile", False, str(response))
            return False

    def test_create_classroom(self):
        """Test classroom creation (teacher only)"""
        classroom_data = {
            "name": "Test Physics Class",
            "subject": "Physics",
            "description": "A test classroom for physics discussions"
        }
        
        success, response = self.make_request('POST', 'classrooms', classroom_data, token=self.teacher_token, expected_status=200)
        if success and 'id' in response:
            self.classroom_id = response['id']
            self.log_test("Create Classroom", True)
            return True
        else:
            self.log_test("Create Classroom", False, str(response))
            return False

    def test_get_classrooms(self):
        """Test getting user's classrooms"""
        success, response = self.make_request('GET', 'classrooms', token=self.teacher_token, expected_status=200)
        if success and isinstance(response, list):
            self.log_test("Get Classrooms", True)
            return True
        else:
            self.log_test("Get Classrooms", False, str(response))
            return False

    def test_get_classroom_details(self):
        """Test getting specific classroom details"""
        if not self.classroom_id:
            self.log_test("Get Classroom Details", False, "No classroom ID available")
            return False
            
        success, response = self.make_request('GET', f'classrooms/{self.classroom_id}', token=self.teacher_token, expected_status=200)
        if success and 'invite_code' in response:
            self.invite_code = response['invite_code']
            self.log_test("Get Classroom Details", True)
            return True
        else:
            self.log_test("Get Classroom Details", False, str(response))
            return False

    def test_join_classroom_with_invite_code(self):
        """Test student joining classroom with invite code"""
        if not hasattr(self, 'invite_code'):
            self.log_test("Join Classroom", False, "No invite code available")
            return False
            
        join_data = {"invite_code": self.invite_code}
        success, response = self.make_request('POST', 'classrooms/join', join_data, token=self.student_token, expected_status=200)
        if success and 'id' in response:
            self.log_test("Join Classroom with Invite Code", True)
            return True
        else:
            self.log_test("Join Classroom with Invite Code", False, str(response))
            return False

    def test_create_discussion_topic(self):
        """Test creating a discussion topic"""
        if not self.classroom_id:
            self.log_test("Create Discussion Topic", False, "No classroom ID available")
            return False
            
        topic_data = {
            "title": "What is quantum mechanics?",
            "content": "Let's discuss the fundamentals of quantum mechanics and its applications.",
            "is_pinned": False
        }
        
        success, response = self.make_request('POST', f'classrooms/{self.classroom_id}/topics', topic_data, token=self.teacher_token, expected_status=200)
        if success and 'id' in response:
            self.topic_id = response['id']
            self.log_test("Create Discussion Topic", True)
            return True
        else:
            self.log_test("Create Discussion Topic", False, str(response))
            return False

    def test_get_topics(self):
        """Test getting topics from classroom"""
        if not self.classroom_id:
            self.log_test("Get Topics", False, "No classroom ID available")
            return False
            
        success, response = self.make_request('GET', f'classrooms/{self.classroom_id}/topics', token=self.teacher_token, expected_status=200)
        if success and isinstance(response, list):
            self.log_test("Get Topics", True)
            return True
        else:
            self.log_test("Get Topics", False, str(response))
            return False

    def test_search_topics(self):
        """Test searching topics"""
        if not self.classroom_id:
            self.log_test("Search Topics", False, "No classroom ID available")
            return False
            
        success, response = self.make_request('GET', f'classrooms/{self.classroom_id}/topics?search=quantum', token=self.teacher_token, expected_status=200)
        if success and isinstance(response, list):
            self.log_test("Search Topics", True)
            return True
        else:
            self.log_test("Search Topics", False, str(response))
            return False

    def test_sort_topics(self):
        """Test sorting topics"""
        if not self.classroom_id:
            self.log_test("Sort Topics", False, "No classroom ID available")
            return False
            
        success, response = self.make_request('GET', f'classrooms/{self.classroom_id}/topics?sort=recent', token=self.teacher_token, expected_status=200)
        if success and isinstance(response, list):
            self.log_test("Sort Topics by Recent", True)
            return True
        else:
            self.log_test("Sort Topics by Recent", False, str(response))
            return False

    def test_pin_topic(self):
        """Test pinning/unpinning topic (teacher only)"""
        if not self.classroom_id or not self.topic_id:
            self.log_test("Pin Topic", False, "No classroom or topic ID available")
            return False
            
        success, response = self.make_request('PUT', f'classrooms/{self.classroom_id}/topics/{self.topic_id}/pin', token=self.teacher_token, expected_status=200)
        if success and 'is_pinned' in response:
            self.log_test("Pin/Unpin Topic", True)
            return True
        else:
            self.log_test("Pin/Unpin Topic", False, str(response))
            return False

    def test_post_message(self):
        """Test posting a message to topic"""
        if not self.topic_id:
            self.log_test("Post Message", False, "No topic ID available")
            return False
            
        message_data = {
            "content": "Great question! Quantum mechanics is the branch of physics that deals with the behavior of matter and energy at the atomic and subatomic level."
        }
        
        success, response = self.make_request('POST', f'topics/{self.topic_id}/messages', message_data, token=self.student_token, expected_status=200)
        if success and 'id' in response:
            self.message_id = response['id']
            self.log_test("Post Message", True)
            return True
        else:
            self.log_test("Post Message", False, str(response))
            return False

    def test_nested_reply(self):
        """Test posting a nested reply to a message"""
        if not self.topic_id or not self.message_id:
            self.log_test("Nested Reply", False, "No topic or message ID available")
            return False
            
        reply_data = {
            "content": "That's a great explanation! Can you elaborate on wave-particle duality?",
            "parent_id": self.message_id
        }
        
        success, response = self.make_request('POST', f'topics/{self.topic_id}/messages', reply_data, token=self.teacher_token, expected_status=200)
        if success and 'id' in response:
            self.log_test("Nested Reply", True)
            return True
        else:
            self.log_test("Nested Reply", False, str(response))
            return False

    def test_get_messages(self):
        """Test getting messages from topic"""
        if not self.topic_id:
            self.log_test("Get Messages", False, "No topic ID available")
            return False
            
        success, response = self.make_request('GET', f'topics/{self.topic_id}/messages', token=self.student_token, expected_status=200)
        if success and isinstance(response, list):
            self.log_test("Get Messages", True)
            return True
        else:
            self.log_test("Get Messages", False, str(response))
            return False

    def test_upvote_message(self):
        """Test upvoting a message"""
        if not self.message_id:
            self.log_test("Upvote Message", False, "No message ID available")
            return False
            
        success, response = self.make_request('POST', f'messages/{self.message_id}/upvote', token=self.teacher_token, expected_status=200)
        if success and 'upvote_count' in response:
            self.log_test("Upvote Message", True)
            return True
        else:
            self.log_test("Upvote Message", False, str(response))
            return False

    def test_edit_message(self):
        """Test editing own message"""
        if not self.message_id:
            self.log_test("Edit Message", False, "No message ID available")
            return False
            
        edit_data = {
            "content": "Great question! Quantum mechanics is the branch of physics that deals with the behavior of matter and energy at the atomic and subatomic level. [EDITED]"
        }
        
        success, response = self.make_request('PUT', f'messages/{self.message_id}', edit_data, token=self.student_token, expected_status=200)
        if success and 'id' in response:
            self.log_test("Edit Own Message", True)
            return True
        else:
            self.log_test("Edit Own Message", False, str(response))
            return False

    def test_get_notifications(self):
        """Test getting user notifications"""
        success, response = self.make_request('GET', 'notifications', token=self.teacher_token, expected_status=200)
        if success and isinstance(response, list):
            self.log_test("Get Notifications", True)
            return True
        else:
            self.log_test("Get Notifications", False, str(response))
            return False

    def test_get_unread_count(self):
        """Test getting unread notification count"""
        success, response = self.make_request('GET', 'notifications/unread-count', token=self.teacher_token, expected_status=200)
        if success and 'count' in response:
            self.log_test("Get Unread Count", True)
            return True
        else:
            self.log_test("Get Unread Count", False, str(response))
            return False

    def test_classroom_analytics(self):
        """Test getting classroom analytics (teacher only)"""
        if not self.classroom_id:
            self.log_test("Classroom Analytics", False, "No classroom ID available")
            return False
            
        success, response = self.make_request('GET', f'classrooms/{self.classroom_id}/analytics', token=self.teacher_token, expected_status=200)
        if success and 'member_count' in response:
            self.log_test("Classroom Analytics", True)
            return True
        else:
            self.log_test("Classroom Analytics", False, str(response))
            return False

    def test_get_classroom_members(self):
        """Test getting classroom members"""
        if not self.classroom_id:
            self.log_test("Get Classroom Members", False, "No classroom ID available")
            return False
            
        success, response = self.make_request('GET', f'classrooms/{self.classroom_id}/members', token=self.teacher_token, expected_status=200)
        if success and isinstance(response, list):
            self.log_test("Get Classroom Members", True)
            return True
        else:
            self.log_test("Get Classroom Members", False, str(response))
            return False

    def test_delete_message(self):
        """Test deleting own message"""
        if not self.message_id:
            self.log_test("Delete Message", False, "No message ID available")
            return False
            
        success, response = self.make_request('DELETE', f'messages/{self.message_id}', token=self.student_token, expected_status=200)
        if success and response.get('deleted'):
            self.log_test("Delete Own Message", True)
            return True
        else:
            self.log_test("Delete Own Message", False, str(response))
            return False

    def run_all_tests(self):
        """Run comprehensive test suite"""
        print("🚀 Starting Classroom Discussion Forum API Tests")
        print("=" * 60)
        
        # Authentication Tests
        print("\n📝 Authentication Tests")
        self.test_teacher_registration()
        self.test_student_registration()
        self.test_login_valid_credentials()
        self.test_login_invalid_credentials()
        self.test_get_user_profile()
        
        # Classroom Tests
        print("\n🏫 Classroom Tests")
        self.test_create_classroom()
        self.test_get_classrooms()
        self.test_get_classroom_details()
        self.test_join_classroom_with_invite_code()
        self.test_get_classroom_members()
        self.test_classroom_analytics()
        
        # Topic Tests
        print("\n💬 Topic Tests")
        self.test_create_discussion_topic()
        self.test_get_topics()
        self.test_search_topics()
        self.test_sort_topics()
        self.test_pin_topic()
        
        # Message Tests
        print("\n📨 Message Tests")
        self.test_post_message()
        self.test_nested_reply()
        self.test_get_messages()
        self.test_upvote_message()
        self.test_edit_message()
        self.test_delete_message()
        
        # Notification Tests
        print("\n🔔 Notification Tests")
        self.test_get_notifications()
        self.test_get_unread_count()
        
        # Results Summary
        print("\n" + "=" * 60)
        print(f"📊 Test Results: {self.tests_passed}/{self.tests_run} passed")
        
        if self.failed_tests:
            print(f"\n❌ Failed Tests ({len(self.failed_tests)}):")
            for failure in self.failed_tests:
                print(f"  • {failure}")
        
        success_rate = (self.tests_passed / self.tests_run) * 100 if self.tests_run > 0 else 0
        print(f"\n✨ Success Rate: {success_rate:.1f}%")
        
        return self.tests_passed == self.tests_run

def main():
    """Main test execution"""
    tester = ClassroomForumTester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())