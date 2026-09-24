class AppUser {
  final String id;
  final String role;
  final String name;
  final String? email;
  final String? enrollmentNumber;
  final String? department;
  final String? division;
  final Map<String, dynamic> raw;

  AppUser({
    required this.id,
    required this.role,
    required this.name,
    this.email,
    this.enrollmentNumber,
    this.department,
    this.division,
    required this.raw,
  });

  factory AppUser.fromJson(Map<String, dynamic> json) {
    return AppUser(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      role: (json['role'] ?? 'student').toString(),
      name: (json['name'] ?? '').toString(),
      email: json['email']?.toString(),
      enrollmentNumber: json['enrollment_number']?.toString(),
      department: json['department']?.toString(),
      division: json['division']?.toString(),
      raw: json,
    );
  }

  Map<String, dynamic> toJson() => raw;

  /// Mirrors the isUserAdmin check in the React app's App.tsx / Login.tsx.
  bool get isAdmin =>
      role == 'admin' ||
      role == 'SuperAdmin' ||
      (email != null && email!.isNotEmpty && (enrollmentNumber == null || enrollmentNumber!.isEmpty));
}
