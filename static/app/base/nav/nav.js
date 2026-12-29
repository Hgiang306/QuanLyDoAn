define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  return [
    {
      title: "News",
      title_translate: "News",
      type: "view",
      collectionName: "index",
      route: "index",
      $ref: "app/pinboard/PinboardView",
      icon: "<i class='fa fa-columns'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Dashboard",
      title_translate: "Dashboard",
      type: "view",
      collectionName: "dashboard",
      route: "dashboard",
      $ref: "app/base/IndexView",
      icon: "<i class='fa fa-columns'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Calendar",
      title_translate: "Calendar",
      type: "view",
      collectionName: "scheduler",
      route: "scheduler/calendar",
      $ref: "app/scheduler/full_calendar/FullCalendarView",
      visible: function () {
        return false;
      },
    },
    {
      title: "Report",
      title_translate: "Report",
      type: "view",
      collectionName: "employee",
      route: "report/time_sheet",
      $ref: "app/report/time_sheet/ReportView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Report",
      title_translate: "Report",
      type: "view",
      collectionName: "employee",
      route: "report/time_logs",
      $ref: "app/report/time_logs/ReportView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Report",
      title_translate: "Report",
      type: "view",
      collectionName: "employee",
      route: "report/calendar",
      $ref: "app/report/calendar/ReportView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Quy Trình Mẫu",
      title_translate: "Quy Trình Mẫu",
      type: "view",
      collectionName: "project_process_template",
      route: "project_process_template/collection",
      $ref: "app/project_process_template/CollectionView",
      icon: "<i class='fa fa-file-alt'></i>",
      // visible: function () {
      //   return (this.userHasRole("admin"));
      // },
    },
    {
      title: "Quy Trình Mẫu",
      title_translate: "Quy Trình Mẫu",
      type: "view",
      collectionName: "project_process_template",
      route: "project_process_template/model(/:id)",
      $ref: "app/project_process_template/ModelView",
      visible: function () {
        return this.userHasRole("admin");
      },
    },
    {
      title: "Group Project",
      title_translate: "Group Project",
      type: "view",
      collectionName: "group_project",
      route: "group_project/collection",
      $ref: "app/setting/group_project/CollectionView",
      icon: "<i class='fa fa-file-alt'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Group Project",
      title_translate: "Group Project",
      type: "view",
      collectionName: "group_project",
      route: "group_project/model(/:id)",
      $ref: "app/setting/group_project/ModelView",
      visible: function () {
        return false;
      },
    },
    {
      title: "Project",
      title_translate: "Project",
      type: "view",
      collectionName: "project",
      route: "project/collection",
      $ref: "app/project/CollectionView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Project",
      title_translate: "Project",
      type: "view",
      collectionName: "project",
      route: "project/model(/:id)",
      $ref: "app/project/ModelView",
      icon: "<i class='fa fa-cog'></i>",
      visible: function () {
        return false;
      },
    },
    // {
    //   title: "Project Process",
    //   title_translate: "Project Process",
    //   type: "view",
    //   collectionName: "project_process",
    //   route: "project_process/collection",
    //   $ref: "app/project_process/ProcessView",
    //   icon: "<i class='fa fa-cube'></i>",
    //   visible: function () {
    //     return false;
    //   },
    // },
    {
      title: "Summary",
      title_translate: "Summary",
      type: "view",
      collectionName: "project_summary",
      route: "project/summary",
      $ref: "app/project/SummaryView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Back Log",
      title_translate: "Back Log",
      type: "view",
      collectionName: "back_log",
      route: "back_log/collection",
      $ref: "app/project/back_log/BackLogView",
      // $ref: "app/project/back_log/old/TestView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Project Task",
      title_translate: "Project Task",
      type: "view",
      collectionName: "project_task",
      route: "project_task/collection",
      $ref: "app/task/CollectionView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Project Task Detail",
      title_translate: "Project Task Detail",
      type: "view",
      collectionName: "project_task",
      route: "project_task/model",
      $ref: "app/task/ModelView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Project Member",
      title_translate: "Project Member",
      type: "view",
      collectionName: "project_member",
      route: "project_member/collection",
      $ref: "app/project/project_member/CollectionView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },

    {
      title: "Employee",
      title_translate: "Employee",
      type: "view",
      collectionName: "employee",
      route: "employee/collection",
      $ref: "app/setting/employee/CollectionView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Employee",
      title_translate: "Employee",
      type: "view",
      collectionName: "employee",
      route: "employee/model",
      $ref: "app/setting/employee/ModelView",
      icon: "<i class='fa fa-cube'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Manage Posts",
      title_translate: "Manage Posts",
      type: "view",
      collectionName: "manage_posts",
      route: "manage_posts",
      $ref: "app/manage_posts/ManagePostsView",
      // icon: "<i class='fa fa-building'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Banner",
      title_translate: "Banner",
      type: "view",
      collectionName: "banner",
      route: "banner/collection",
      $ref: "app/manage_posts/banner/CollectionView",
      visible: function () {
        return false;
      },
    },
    {
      title: "Banner",
      title_translate: "Banner",
      type: "view",
      collectionName: "banner",
      route: "banner/model",
      $ref: "app/manage_posts/banner/ModelView",
      icon: "<i class='fa fa-location-arrow'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Post Category",
      title_translate: "Post Category",
      type: "view",
      collectionName: "post_category",
      route: "post_category/collection",
      $ref: "app/manage_posts/post_category/CollectionView",
      visible: function () {
        return false;
      },
    },
    {
      title: "Post Category",
      title_translate: "Post Category",
      type: "view",
      collectionName: "post_category",
      route: "post_category/model",
      $ref: "app/manage_posts/post_category/ModelView",
      visible: function () {
        return false;
      },
    },
    {
      title: "Post",
      title_translate: "Post",
      type: "view",
      collectionName: "post",
      route: "post/collection",
      $ref: "app/manage_posts/post/CollectionView",
      visible: function () {
        return false;
      },
    },
    {
      title: "Post",
      title_translate: "Post",
      type: "view",
      collectionName: "post",
      route: "post/model",
      $ref: "app/manage_posts/post/ModelView",
      visible: function () {
        return false;
      },
    },
    {
      title: "News",
      title_translate: "News",
      type: "view",
      collectionName: "pinboard/posts",
      route: "pinboard/posts",
      $ref: "app/pinboard/PinboardView",
      icon: "<i class='fa fa-columns'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Post Detail",
      title_translate: "Post Detail",
      type: "view",
      collectionName: "post",
      route: "pinboard/post/detail",
      $ref: "app/manage_posts/post_detail/PostDetailView",
      icon: "<i class='fa fa-columns'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Settings",
      title_translate: "Settings",
      type: "view",
      collectionName: "settings",
      route: "settings",
      $ref: "app/base/MenuView",
      // icon: "<i class='fa fa-building'></i>",
      visible: function () {
        return false;
      },
    },

    {
      type: "view",
      collectionName: "employee_tree",
      route: "employee_tree",
      $ref: "app/org_structure/EmployeeTreeView",
      // icon: "<i class='fa fa-building'></i>",
    },
    {
      type: "view",
      collectionName: "department_tree",
      route: "department_tree",
      $ref: "app/org_structure/DepartmentTreeView",
    },
    {
      title: "Location",
      title_translate: "Location",
      type: "view",
      collectionName: "location",
      route: "location/collection",
      $ref: "app/location/CollectionView",
      icon: "<i class='fa fa-location-arrow'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Location",
      title_translate: "Location",
      type: "view",
      collectionName: "location",
      route: "location/model",
      $ref: "app/location/ModelView",
      icon: "<i class='fa fa-location-arrow'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Designation",
      title_translate: "Designation",
      type: "view",
      collectionName: "designation",
      route: "designation/collection",
      $ref: "app/setting/designation/CollectionView",
      icon: "<i class='fa fa-location-arrow'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Designation",
      title_translate: "Designation",
      type: "view",
      collectionName: "designation",
      route: "designation/model",
      $ref: "app/setting/designation/ModelView",
      icon: "<i class='fa fa-location-arrow'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Department",
      title_translate: "Department",
      type: "view",
      collectionName: "department",
      route: "department/collection",
      $ref: "app/setting/department/CollectionView",
      icon: "<i class='fa fa-building'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Department",
      title_translate: "Department",
      type: "view",
      collectionName: "department",
      route: "department/model",
      $ref: "app/setting/department/ModelView",
      icon: "<i class='fa fa-building'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Country",
      title_translate: "Country",
      type: "view",
      collectionName: "country",
      route: "country/collection",
      $ref: "app/country/CollectionView",
      icon: "<i class='fa fa-globe'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Country",
      title_translate: "Country",
      type: "view",
      collectionName: "country",
      route: "country/model",
      $ref: "app/country/ModelView",
      icon: "<i class='fa fa-globe'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "District",
      title_translate: "District",
      type: "view",
      collectionName: "district",
      route: "district/collection",
      $ref: "app/district/CollectionView",
      icon: "<i class='fa fa-building></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "District",
      title_translate: "District",
      type: "view",
      collectionName: "district",
      route: "district/model",
      $ref: "app/district/ModelView",
      icon: "<i class='fa fa-building'></i>",
      visible: function () {
        return false;
      },
    },

    {
      title: "Currency",
      title_translate: "Currency",
      type: "view",
      collectionName: "currency",
      route: "currency/collection",
      $ref: "app/setting/currency/CollectionView",
      icon: "<i class='fa fa-building></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Currency",
      title_translate: "Currency",
      type: "view",
      collectionName: "currency",
      route: "currency/model",
      $ref: "app/setting/currency/ModelView",
      icon: "<i class='fa fa-building'></i>",
      visible: function () {
        return false;
      },
    },

    {
      title: "Employee Type",
      title_translate: "Employee Type",
      type: "view",
      collectionName: "employee_type",
      route: "employee_type/collection",
      $ref: "app/setting/employee_type/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Employee Type",
      title_translate: "Employee Type",
      type: "view",
      collectionName: "employee_type",
      route: "employee_type/model",
      $ref: "app/setting/employee_type/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Source Of Hire",
      title_translate: "Source Of Hire",
      type: "view",
      collectionName: "source_of_hire",
      route: "source_of_hire/collection",
      $ref: "app/source_of_hire/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Source Of Hire",
      title_translate: "Source Of Hire",
      type: "view",
      collectionName: "source_of_hire",
      route: "source_of_hire/model",
      $ref: "app/source_of_hire/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Marital Status",
      title_translate: "Marital Status",
      type: "view",
      collectionName: "marital_status",
      route: "marital_status/collection",
      $ref: "app/setting/marital_status/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Marital Status",
      title_translate: "Marital Status",
      type: "view",
      collectionName: "marital_status",
      route: "marital_status/model",
      $ref: "app/setting/marital_status/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    // {
    //   title: "Employee Change History",
    //   title_translate: "Employee Change History",
    //   type: "view",
    //   collectionName: "employee_change_history",
    //   route: "employee_change_history/model",
    //   $ref: "app/setting/employee_change_history/ModelView",
    //   icon: "<i class='fa-solid fa-user-minus'></i>",
    //   visible: function () {
    //     return false;
    //   },
    // },

    {
      title: "Employee Change History",
      title_translate: "Employee Change History",
      type: "view",
      collectionName: "employee_change_history",
      route: "employee/employee_change_history",
      $ref: "app/setting/employee/EmployeeChangeHistoryView",
      visible: function () {
        return false;
      },
    },

    {
      title: "Ticket",
      title_translate: "Ticket",
      type: "view",
      collectionName: "ticket",
      route: "ticket/collection",
      $ref: "app/ticket/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Ticket",
      title_translate: "Ticket",
      type: "view",
      collectionName: "ticket",
      route: "ticket/model",
      $ref: "app/ticket/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Project Role",
      title_translate: "Project Role",
      type: "view",
      collectionName: "project_role",
      route: "project_role/collection",
      $ref: "app/project_role/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Project Role",
      title_translate: "Project Role",
      type: "view",
      collectionName: "project_role",
      route: "project_role/model",
      $ref: "app/project_role/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Leave Type",
      title_translate: "Leave Type",
      type: "view",
      collectionName: "leave_type",
      route: "leave_type/collection",
      $ref: "app/setting/leave_type/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Leave Type",
      title_translate: "Leave Type",
      type: "view",
      collectionName: "leave_type",
      route: "leave_type/model",
      $ref: "app/setting/leave_type/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Leave Request",
      title_translate: "Leave Request",
      type: "view",
      collectionName: "leave_tracker",
      route: "leave_tracker/summary",
      $ref: "app/leave_tracker/SummaryView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Leave Request",
      title_translate: "Leave Request",
      type: "view",
      collectionName: "leave_request",
      route: "leave_request/collection",
      $ref: "app/leave_tracker/leave_request/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Leave Request",
      title_translate: "Leave Request",
      type: "view",
      collectionName: "leave_request",
      route: "leave_request/model",
      $ref: "app/leave_tracker/leave_request/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Leave Balance",
      title_translate: "Leave Balance",
      // "title": "TRANSLATE:tieu_de",
      // "title_translate": "TRANSLATE:tieu_de",
      type: "view",
      collectionName: "leave_balance",
      route: "leave_balance/collection",
      $ref: "app/leave_tracker/leave_balance/View",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Workflow",
      title_translate: "Workflow",
      type: "view",
      collectionName: "workflow",
      route: "workflow/collection",
      $ref: "app/workflow/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Workflow",
      title_translate: "Workflow",
      type: "view",
      collectionName: "workflow",
      route: "workflow/model",
      $ref: "app/workflow/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Notify",
      title_translate: "Notify",
      type: "view",
      collectionName: "notify",
      route: "notify/collection",
      $ref: "app/setting/notify/CollectionView",
      icon: "<i class='fa fa-file-alt'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Notify",
      title_translate: "Notify",
      type: "view",
      collectionName: "notify",
      route: "notify/model(/:id)",
      $ref: "app/setting/notify/ModelView",
      visible: function () {
        return false;
      },
    },
    {
      title: "Job Opening",
      title_translate: "Job Opening",
      type: "view",
      collectionName: "job",
      route: "job/collection",
      $ref: "app/setting/job/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Job Opening",
      title_translate: "Job Opening",
      type: "view",
      collectionName: "job",
      route: "job/model",
      $ref: "app/setting/job/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Candidates",
      title_translate: "Candidates",
      type: "view",
      collectionName: "candidates",
      route: "candidates/collection",
      $ref: "app/candidates/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Candidates",
      title_translate: "Candidates",
      type: "view",
      collectionName: "candidates",
      route: "candidates/model",
      $ref: "app/candidates/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Interviews",
      title_translate: "Interviews",
      type: "view",
      collectionName: "interviews",
      route: "interviews/collection",
      $ref: "app/interviews/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Interviews",
      title_translate: "Interviews",
      type: "view",
      collectionName: "interviews",
      route: "interviews/model",
      $ref: "app/interviews/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Create Client",
      title_translate: "Create Client",
      type: "view",
      collectionName: "create_client",
      route: "create_client/collection",
      $ref: "app/create_client/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Create Client",
      title_translate: "Create Client",
      type: "view",
      collectionName: "create_client",
      route: "create_client/model",
      $ref: "app/create_client/ModelView",
      icon: "<i class='fa-solid fa-user-minus'></i>",
      visible: function () {
        return false;
      },
    },
    {
      title: "Expense Claim",
      title_translate: "Expense Claim",
      type: "view",
      collectionName: "expense_claim",
      route: "expense_claim/collection",
      $ref: "app/project/expense_claim/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    ////// Payroll
    {
      title: "Payroll",
      title_translate: "Payroll",
      type: "view",
      collectionName: "payroll",
      route: "payroll/summary",
      $ref: "app/payroll/detail/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    // {
    //   title: "Payroll",
    //   title_translate: "Payroll",
    //   type: "view",
    //   collectionName: "payroll",
    //   route: "payroll/detail",
    //   $ref: "app/payroll/detail/View",
    //   icon: "<i class='fa-solid fa-user-minus></i>",
    //   visible: function () {
    //     return false;
    //   },
    // },
    {
      title: "Payroll",
      title_translate: "Payroll",
      type: "view",
      collectionName: "payroll",
      route: "payroll/collection",
      $ref: "app/payroll/detail/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Payroll",
      title_translate: "Payroll",
      type: "view",
      collectionName: "payroll",
      route: "payroll/model",
      $ref: "app/payroll/detail/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
     {
      title: "Timesheet Summary",
      title_translate: "Timesheet_Summary",
      type: "view",
      collectionName: "timesheet_summary",
      route: "timesheet_summary/collection",
      $ref: "app/payroll/timesheet_summary/View",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    // {
    //   title: "Timesheet Summary",
    //   title_translate: "Timesheet_Summary",
    //   type: "view",
    //   collectionName: "timesheet_summary",
    //   route: "timesheet_summary/collection",
    //   $ref: "app/payroll/timesheet_summary/CollectionView",
    //   icon: "<i class='fa-solid fa-user-minus></i>",
    // },
    // {
    //   title: "Timesheet Summary",
    //   title_translate: "Timesheet_Summary",
    //   type: "view",
    //   collectionName: "timesheet_summary",
    //   route: "timesheet_summary/model",
    //   $ref: "app/payroll/timesheet_summary/ModelView",
    //   icon: "<i class='fa-solid fa-user-minus></i>",
    // },
    {
      title: "Timesheet",
      title_translate: "Timesheet",
      type: "view",
      collectionName: "timesheet",
      route: "timesheet/collection",
      $ref: "app/payroll/timesheet/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Timesheet",
      title_translate: "Timesheet",
      type: "view",
      collectionName: "timesheet",
      route: "timesheet/model",
      $ref: "app/payroll/timesheet/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Timekeeping",
      title_translate: "Timekeeping",
      type: "view",
      collectionName: "payroll",
      route: "payroll/timekeeping",
      $ref: "app/payroll/timekeeping/TimesheetView",
      icon: "<i class='fa-solid fa-user-minus></i>",
      visible: function () {
        return false;
      },
    },
    // {
    //   title: "Attendance",
    //   title_translate: "Attendance",
    //   type: "view",
    //   collectionName: "payroll",
    //   route: "payroll/attendance",
    //   $ref: "app/payroll/attendance/CollectionView",
    //   icon: "<i class='fa-solid fa-user-minus></i>",
    // },
    {
      title: "Employee Shift (Attendance)",
      title_translate: "Employee_Shift_Attendance",
      type: "view",
      collectionName: "employee_shift",
      route: "employee_shift/collection",
      $ref: "app/payroll/employee_shift/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Employee Shift (Attendance)",
      title_translate: "Employee_Shift_Attendance",
      type: "view",
      collectionName: "employee_shift",
      route: "employee_shift/model",
      $ref: "app/payroll/employee_shift/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Calendar",
      title_translate: "Calendar",
      type: "view",
      collectionName: "payroll",
      route: "payroll/calendar",
      $ref: "app/payroll/calendar/ReportView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Setting",
      title_translate: "Setting",
      type: "view",
      collectionName: "payroll",
      route: "payroll/setting",
      $ref: "app/payroll/setting/View",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance Status",
      title_translate: "Attendance_Status",
      type: "view",
      collectionName: "attendance_status",
      route: "attendance_status/collection",
      $ref: "app/payroll/setting/attendance_status/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance Status",
      title_translate: "Attendance_Status",
      type: "view",
      collectionName: "attendance_status",
      route: "attendance_status/model",
      $ref: "app/payroll/setting/attendance_status/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance Device",
      title_translate: "Attendance_Device",
      type: "view",
      collectionName: "attendance_device",
      route: "attendance_device/collection",
      $ref: "app/payroll/setting/attendance_device/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance Device",
      title_translate: "Attendance_Device",
      type: "view",
      collectionName: "attendance_device",
      route: "attendance_device/model",
      $ref: "app/payroll/setting/attendance_device/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance User",
      title_translate: "Attendance_User",
      type: "view",
      collectionName: "attendance_user",
      route: "attendance_user/collection",
      $ref: "app/payroll/setting/attendance_user/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance User",
      title_translate: "Attendance_User",
      type: "view",
      collectionName: "attendance_user",
      route: "attendance_user/model",
      $ref: "app/payroll/setting/attendance_user/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance Log",
      title_translate: "Attendance_Log",
      type: "view",
      collectionName: "attendance_log",
      route: "attendance_log/collection",
      $ref: "app/payroll/setting/attendance_log/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Attendance Log",
      title_translate: "Attendance_Log",
      type: "view",
      collectionName: "attendance_log",
      route: "attendance_log/model",
      $ref: "app/payroll/setting/attendance_log/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },

    {
      title: "Attendance Log",
      title_translate: "Attendance_Log",
      type: "view",
      collectionName: "attendance_log",
      route: "attendance_log/list_detail",
      $ref: "app/payroll/setting/attendance_log/ListDetailView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Salary",
      title_translate: "Salary",
      type: "view",
      collectionName: "salary",
      route: "salary/collection",
      $ref: "app/payroll/setting/salary/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Salary",
      title_translate: "Salary",
      type: "view",
      collectionName: "salary",
      route: "salary/model",
      $ref: "app/payroll/setting/salary/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },

    {
      title: "Adjustment",
      title_translate: "Adjustment",
      type: "view",
      collectionName: "adjustment",
      route: "adjustment/collection",
      $ref: "app/payroll/setting/adjustment/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Adjustment",
      title_translate: "Adjustment",
      type: "view",
      collectionName: "adjustment",
      route: "adjustment/model",
      $ref: "app/payroll/setting/adjustment/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Shift Schedule",
      title_translate: "Shift_Schedule",
      type: "view",
      collectionName: "shift_schedule",
      route: "shift_schedule/collection",
      $ref: "app/payroll/setting/shift_schedule/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Shift Schedule",
      title_translate: "Shift_Schedule",
      type: "view",
      collectionName: "shift_schedule",
      route: "shift_schedule/model",
      $ref: "app/payroll/setting/shift_schedule/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Shift",
      title_translate: "Shift",
      type: "view",
      collectionName: "shift",
      route: "shift/collection",
      $ref: "app/payroll/setting/shift/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Shift",
      title_translate: "Shift",
      type: "view",
      collectionName: "shift",
      route: "shift/model",
      $ref: "app/payroll/setting/shift/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },

    {
      title: "Payroll Type",
      title_translate: "Payroll_Type",
      type: "view",
      collectionName: "payroll_type",
      route: "payroll_type/collection",
      $ref: "app/payroll/setting/payroll_type/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Payroll Type",
      title_translate: "Payroll_Type",
      type: "view",
      collectionName: "payroll_type",
      route: "payroll_type/model",
      $ref: "app/payroll/setting/payroll_type/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },

    {
      title: "Overtime",
      title_translate: "Overtime",
      type: "view",
      collectionName: "overtime",
      route: "overtime/collection",
      $ref: "app/payroll/setting/overtime/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Overtime",
      title_translate: "Overtime",
      type: "view",
      collectionName: "overtime",
      route: "overtime/model",
      $ref: "app/payroll/setting/overtime/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },

    {
      title: "Overtime Type",
      title_translate: "Overtime_Type",
      type: "view",
      collectionName: "overtime_type",
      route: "overtime_type/collection",
      $ref: "app/payroll/setting/overtime_type/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Overtime Type",
      title_translate: "Overtime_Type",
      type: "view",
      collectionName: "overtime_type",
      route: "overtime_type/model",
      $ref: "app/payroll/setting/overtime_type/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },

    {
      title: "Public Holiday",
      title_translate: "Public_Holiday",
      type: "view",
      collectionName: "public_holiday",
      route: "public_holiday/collection",
      $ref: "app/payroll/setting/public_holiday/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Public Holiday",
      title_translate: "Public_Holiday",
      type: "view",
      collectionName: "public_holiday",
      route: "public_holiday/model",
      $ref: "app/payroll/setting/public_holiday/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Salary Advance",
      title_translate: "Salary_Advance",
      type: "view",
      collectionName: "salary_advance",
      route: "salary_advance/collection",
      $ref: "app/payroll/setting/salary_advance/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Salary Advance",
      title_translate: "Salary_Advance",
      type: "view",
      collectionName: "salary_advance",
      route: "salary_advance/model",
      $ref: "app/payroll/setting/salary_advance/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Reimbursement",
      title_translate: "Reimbursement",
      type: "view",
      collectionName: "reimbursement",
      route: "reimbursement/collection",
      $ref: "app/payroll/setting/reimbursement/CollectionView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
    {
      title: "Reimbursement",
      title_translate: "Reimbursement",
      type: "view",
      collectionName: "reimbursement",
      route: "reimbursement/model",
      $ref: "app/payroll/setting/reimbursement/ModelView",
      icon: "<i class='fa-solid fa-user-minus></i>",
    },
  ];
});
