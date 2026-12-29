from application.models.user import User
from application.views.user_view import display_user

def create_user():
    name = input("Enter name: ")
    email = input("Enter email: ")
    user = User(name, email)
    user.save()
    display_user(user)