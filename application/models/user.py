class User:
    def __init__(self, name, email):
        self.name = name
        self.email = email

    def save(self):
        # Logic lưu trữ thông tin user vào database
        pass


    
    # image1_id = db.Column(UUID(as_uuid=True), db.ForeignKey('image.id'), nullable=True)
    # image1 = db.relationship("Image", foreign_keys='Student.image1_id')
    # image2_id = db.Column(UUID(as_uuid=True), db.ForeignKey('image.id'), nullable=True)
    # image2 = db.relationship("Image", foreign_keys='Student.image2_id')
    # assignee_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
    #     'employee.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    # assignee = db.relationship("Employee")