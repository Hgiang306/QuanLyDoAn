define(function (require) {
  "use strict";

  return [
    {
      title: "Tổng quan",
      type: "view",
      collectionName: "dashboard",
      route: "dashboard",
      $ref: "app/dashboard/DashboardView"
    },
    {
      title: "Tổng quan",
      type: "view",
      collectionName: "index",
      route: "index",
      $ref: "app/dashboard/DashboardView"
    },
    {
      title: "Danh mục Đề tài",
      type: "view",
      collectionName: "projects",
      route: "projects",
      $ref: "app/project/ProjectsView"
    },
    {
      title: "Duyệt Đề tài",
      type: "view",
      collectionName: "project-approval",
      route: "project-approval",
      $ref: "app/project/ProjectsView",
      viewData: { mode: "approval" }
    },
    {
      title: "Báo cáo Đề tài",
      type: "view",
      collectionName: "report",
      route: "report",
      $ref: "app/report/ReportView"
    },
    {
      title: "Quản lý Công việc",
      type: "view",
      collectionName: "tasks",
      route: "tasks",
      $ref: "app/task/TasksWorkspaceView"
    },
    {
      title: "Tiến độ Gantt",
      type: "view",
      collectionName: "timeline",
      route: "timeline",
      $ref: "app/task/TasksWorkspaceView",
      viewData: { initialMode: "gantt" }
    },
    {
      title: "Lịch biểu tháng",
      type: "view",
      collectionName: "calendar",
      route: "calendar",
      $ref: "app/scheduler/CalendarView"
    },
    {
      title: "Bảng Kanban",
      type: "view",
      collectionName: "kanban",
      route: "kanban",
      $ref: "app/task/TasksWorkspaceView",
      viewData: { initialMode: "kanban" }
    },
    {
      title: "Chi tiết Công việc",
      type: "view",
      collectionName: "task",
      route: "task",
      $ref: "app/task/TasksWorkspaceView",
      viewData: { initialMode: "list" }
    },
    {
      title: "Nhật ký 12 Tuần",
      type: "view",
      collectionName: "weekly",
      route: "weekly",
      $ref: "app/weekly/WeeklyView"
    },
    {
      title: "Mốc đồ án",
      type: "view",
      collectionName: "milestones",
      route: "milestones",
      $ref: "app/milestone/MilestonesView"
    },
    {
      title: "Duyệt Báo cáo",
      type: "view",
      collectionName: "review",
      route: "review",
      $ref: "app/review/ReviewView"
    },
    {
      title: "Hồ sơ Bảo vệ",
      type: "view",
      collectionName: "defense",
      route: "defense",
      $ref: "app/defense/DefenseView"
    },
    {
      title: "Cơ cấu Khoa - Ngành",
      type: "view",
      collectionName: "catalog",
      route: "catalog",
      $ref: "app/catalog/CatalogView"
    },
    {
      title: "Giảng viên HD",
      type: "view",
      collectionName: "lecturers",
      route: "lecturers",
      $ref: "app/members/MembersView",
      viewData: { mode: "lecturers" }
    },
    {
      title: "Sinh viên ĐATN",
      type: "view",
      collectionName: "students",
      route: "students",
      $ref: "app/members/MembersView",
      viewData: { mode: "students" }
    },
    {
      title: "Thành viên & GV",
      type: "view",
      collectionName: "members",
      route: "members",
      $ref: "app/members/MembersView"
    },
    {
      title: "Bảng tin thông báo",
      type: "view",
      collectionName: "pinboard",
      route: "pinboard",
      $ref: "app/pinboard/PinboardView"
    },
    {
      title: "Phiếu thắc mắc",
      type: "view",
      collectionName: "tickets",
      route: "tickets",
      $ref: "app/ticket/TicketsView"
    },
    {
      title: "Tin nhắn",
      type: "view",
      collectionName: "chat",
      route: "chat",
      $ref: "app/chat/ChatPageView"
    },
    {
      title: "Thiết lập Quy định ĐATN",
      type: "view",
      collectionName: "settings",
      route: "settings",
      $ref: "app/settings/SettingsView"
    },
    {
      title: "Nhật ký Hoạt động",
      type: "view",
      collectionName: "activity-log",
      route: "activity-log",
      $ref: "app/activity_log/ActivityLogView"
    },
    {
      title: "Đổi mật khẩu",
      type: "view",
      collectionName: "change_password",
      route: "change_password",
      $ref: "app/auth/ChangePasswordView"
    }
  ];
});
