define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/back_log_view.html'),
        schema = require('json!schema/TaskSchema.json');

    var MenuView = require('app/project/MenuView');
    var TemplateHelper = require("app/common/TemplateHelper");

    var EpicDialogView = require('app/project/back_log/EpicDialogView');
    var SprintDialogView = require('app/project/back_log/SprintDialogView');
    var TaskDialogView = require('app/task/ModelDialogView');
    var MemberDialogView = require('app/project/project_member/MemberDialogView');

    var CompleteSprintDialogView = require('app/project/back_log/CompleteSprintDialogView');

    var list_priority = require('json!app/constant/TaskPriorities.json');
    var list_type = require('json!app/constant/TaskTypes.json');
    var list_status = require('json!app/constant/TaskStatus.json');

    var task_colors = require('json!app/constant/task_colors.json');
    var row_class_status = task_colors.class_status;
    var row_class_priority = task_colors.class_priority;
    // var row_class_type = task_colors.class_type;

    var store_data = {};
    var group_tasks = {};

    return Gonrin.View.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task",
        collectionName2: "sprint",
        collectionName3: "epic",
        pathCollectionName: "project/back_log",
        back_bone_route: "back_log/collection",
        datatableClass: "table table-hover",
        project_id: null,
        backlog_container: "#backlog_container",
        epic_container: "epic_container",
        filterObj: {},
        tools: [],
        uiControl: {
            orderBy: [],
            extra_params: {},
            fields: [],
            selectedTrClass: "bg-none",
            datatableClass: "table table-mobile",
        },
        initialize: function () {
            this.getApp().showloading();
        },
        render: function () {
            var self = this;
            self.project_id = this.getApp().getRouter().getParam("project_id");
            if (!self.project_id) {
                let ret_text = `<div class="page-title text-uppercase text-center text-title mt-lg-3 
                     text-info" id="title_collection">Project not found</div>`;
                self.$el.html(ret_text);
                return false;
            }
            store_data = {};
            group_tasks = {};

            self.registerMenu();
            self.fetch_data();
            return this;
        },
        registerMenu: function () {
            var self = this;
            var menuView = new MenuView();
            menuView.model.set("id", this.getApp().getRouter().getParam("project_id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            self.getApp().addActiveMenu("#back_log")
        },
        fetch_data: function () {
            var self = this;
            let extra_params = '';
            let epic_id = self.getApp().getRouter().getParam("epic_id");
            if (!!epic_id) {
                extra_params += ("&epic_id=" + epic_id);
            }
            let name_for_search = self.$el.find("#search_task").val();
            if (!!name_for_search) {
                extra_params += ("&name_for_search=" + name_for_search);
            }
            let ajax_url = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName
                + "?project_id=" + self.project_id + extra_params;
            $.ajax({
                url: ajax_url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    store_data = response;
                    self.render_backlog();
                    self.render_epic();
                    self.registerEvents();
                },
                error: function () {
                    console.log("fetch_data_error--------------");
                    self.registerEvents();
                },
                complete: function () {
                    self.getApp().hideloading();
                }
            });
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#title_collection").html("Project Back Log");

            self.$el.find('#add_member').unbind("click").bind("click", function () {
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                var addMemberDialogView = new MemberDialogView({
                    viewData: {
                        "id": null,
                        "project_id": project_id,
                    }
                });
                addMemberDialogView.on("project_member", function (event) {
                    self.fetch_data();
                })
                addMemberDialogView.dialog({ "size": "small" });
            });

            self.$el.find(`#btn_epic`).unbind("click").bind("click", function () {
                self.$el.find("#" + self.epic_container).toggle();
            });

            self.$el.find('#create_epic').unbind("click").bind("click", function () {
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                let addEpicDialogView = new EpicDialogView({
                    viewData: {
                        "project_id": project_id,
                        "project": store_data.project
                    }
                });
                addEpicDialogView.on("project_epic", function (event) {
                    if (!!self.getApp().getRouter().getParam("epic_id")) {
                        self.getApp().getRouter().refresh();
                    } else {
                        self.fetch_data();
                    }
                });
                addEpicDialogView.dialog({ "size": "small" });
            });

            self.$el.find(`[data-id="create_task"]`).unbind("click").bind("click", function () {
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "danger" });
                    return false;
                }

                let sprint_id = null;
                let sprint_name = null;
                let sprint_name_for_search = null;
                let sprint_card = this.closest(`[data-key="sprint-card"]`);
                if (!!sprint_card) {
                    sprint_id = sprint_card.dataset.id;
                    if (!sprint_id) {
                        self.getApp().notify({ message: "Sprint id not found!" }, { type: "danger" });
                        return false;
                    }
                    let sprints_in_project = store_data?.sprint;
                    if (!!sprints_in_project && sprints_in_project.length > 0) {
                        for (let i = 0; i < sprints_in_project.length; i++) {
                            if (sprints_in_project[i].id == sprint_id) {
                                sprint_name = sprints_in_project[i].name;
                                sprint_name_for_search = sprints_in_project[i].name_for_search;
                            }
                        }
                    }
                }
                let epic_id = self.getApp().getRouter().getParam("epic_id");
                let epic_name = null;
                let epic_name_for_search = null;
                if (!!epic_id) {
                    let epic_data = self.get_epic_data(epic_id);
                    epic_name = epic_data?.name;
                    epic_name_for_search = epic_data?.name_for_search;
                }
                let task_view_data = {
                    "project_id": project_id,
                    "sprint_id": sprint_id,
                    "sprint_name": sprint_name,
                    "sprint_name_for_search": sprint_name_for_search,
                    "epic_id": epic_id,
                    "epic_name": epic_name,
                    "epic_name_for_search": epic_name_for_search
                };
                self.open_task(task_view_data);
                // let addTaskDialogView = new TaskDialogView({
                //     viewData: task_view_data
                // });

                // addTaskDialogView.on("saveTask", function (event) {
                //     self.fetch_data();
                // });
                // addTaskDialogView.dialog({ "size": "large" });
            });

            self.$el.find(`[data-key="task"]`).unbind("click").bind("click", function () {
                let task_id = this.dataset.id;
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                self.open_task({
                    "id": task_id,
                    "project_id": project_id
                });
            });

            self.$el.find(`[data-key="ordinal-task"]`).unbind("click").bind("click", function (event) {
                event.stopPropagation();
            });

            self.$el.find(`[data-key="ordinal-task"] [data-act]`).unbind("click").bind("click", function () {
                let task_action = this.dataset.act;
                let task_id = this.closest(`[data-key="task"]`)?.dataset?.id;
                let parent_task_id = this.closest(`[data-key="task"]`)?.dataset?.parentid;
                let sprint_id = this.closest(`[data-key="sprint-card"]`)?.dataset?.id || null;
                let project_id = self.getApp().getRouter().getParam("project_id");

                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "warning" });
                    return false;
                }
                // if (!sprint_id) {
                //     self.getApp().notify({ message: "Sprint id not found!" }, { type: "warning" });
                //     return false;
                // }                
                if (!task_id) {
                    self.getApp().notify({ message: "Task id not found!" }, { type: "warning" });
                    return false;
                }
                ////// format_data_post
                let data_post = {
                    "project_id": project_id,
                    "sprint_id": sprint_id,
                    "task_id": task_id,
                    "action": task_action,
                    "tasks_ord": []
                };
                let tasks = group_tasks[sprint_id || "back_log"];
                if (tasks.length <= 1) {
                    self.getApp().notify({ message: "The only task in this sprint (log)" }, { type: "warning" });
                    return false;
                }
                //// rearrange ordinal parent_tasks
                let parent_tasks = [];
                let parent_tasks_ord = {};
                let sub_tasks = [];
                let temp_ordinal = 0;
                for (let i = 0; i < tasks.length; i++) {
                    if (!!tasks[i].parent_task_id) {
                        sub_tasks.push(tasks[i]);
                        continue;
                    }
                    temp_ordinal = temp_ordinal + 10;
                    tasks[i].ordinal = temp_ordinal;
                    parent_tasks.push(tasks[i]);
                    parent_tasks_ord[tasks[i].id] = tasks[i].ordinal;
                }
                //// rearrange ordinal sub_tasks                
                let temp_sub_ordinal = {};
                for (let i = 0; i < sub_tasks.length; i++) {
                    if (!temp_sub_ordinal[sub_tasks[i].parent_task_id]) {
                        temp_sub_ordinal[sub_tasks[i].parent_task_id] = 10
                    } else {
                        temp_sub_ordinal[sub_tasks[i].parent_task_id] += 10
                    }
                    sub_tasks[i].sub_ordinal = temp_sub_ordinal[sub_tasks[i].parent_task_id];
                    if (parent_tasks_ord[sub_tasks[i].parent_task_id]) {
                        sub_tasks[i].ordinal = parent_tasks_ord[sub_tasks[i].parent_task_id];
                    }
                }
                console.log("parent_tasks==========================================", parent_tasks);

                let flag = false;
                let target_task_id = null;
                let target_task_ordinal = null;
                let target_task_sub_ordinal = null;
                if (!parent_task_id) {
                    for (let i = 0; i < parent_tasks.length; i++) {
                        if (!parent_tasks[i]?.id) { continue };
                        if (parent_tasks[i].id != task_id) { continue }
                        flag = true;
                        if (task_action == "up") {
                            if (i == 0) {
                                self.getApp().notify({ message: "The task is in first place" }, { type: "warning" });
                                return false;
                            }
                            let temp = parent_tasks[i].ordinal;
                            data_post["tasks_ord"].push(
                                { "task_id": parent_tasks[i].id, "ordinal": parent_tasks[i - 1].ordinal, "sub_ordinal": null },
                                { "task_id": parent_tasks[i - 1].id, "ordinal": temp, "sub_ordinal": null }
                            );
                            target_task_id = parent_tasks[i - 1].id;
                            target_task_ordinal = parent_tasks[i - 1].ordinal;
                        } else if (task_action == "down") {
                            if ((i + 1) == parent_tasks.length) {
                                self.getApp().notify({ message: "The task is in the last place" }, { type: "warning" });
                                return false;
                            }
                            let temp = parent_tasks[i].ordinal;
                            data_post["tasks_ord"].push(
                                { "task_id": parent_tasks[i].id, "ordinal": parent_tasks[i + 1].ordinal, "sub_ordinal": null },
                                { "task_id": parent_tasks[i + 1].id, "ordinal": temp, "sub_ordinal": null }
                            );
                            target_task_id = parent_tasks[i + 1].id;
                            target_task_ordinal = parent_tasks[i + 1].ordinal;
                        }
                        // for (let j = 0; j < sub_tasks.length; j++) {
                        //     if (sub_tasks[j].parent_task_id == parent_tasks[i].id) {
                        //         sub_tasks[j]['ordinal'] = parent_tasks[i]['ordinal'];
                        //     }
                        //     else if (sub_tasks[j].parent_task_id == target_task_id) {
                        //         sub_tasks[j]['ordinal'] = target_task_ordinal;
                        //     }
                        // }
                        if (parent_tasks[i].id == task_id) { break }
                    }
                } else if (!!parent_task_id) {
                    for (let i = 0; i < sub_tasks.length; i++) {
                        if (!sub_tasks[i]?.id) { continue };
                        if (sub_tasks[i].id != task_id) { continue }
                        flag = true;
                        if (task_action == "up") {
                            if (i == 0) {
                                self.getApp().notify({ message: "The sub task is in first place" }, { type: "warning" });
                                return false;
                            }
                            let temp = sub_tasks[i].sub_ordinal;
                            data_post["tasks_ord"].push(
                                { "task_id": sub_tasks[i].id, "ordinal": null, "sub_ordinal": sub_tasks[i - 1].sub_ordinal },
                                { "task_id": sub_tasks[i - 1].id, "ordinal": null, "sub_ordinal": temp }
                            );
                            target_task_id = sub_tasks[i - 1].id;
                        } else if (task_action == "down") {
                            if (!sub_tasks[i + 1] || sub_tasks[i + 1].parent_task_id != parent_task_id) {
                                self.getApp().notify({ message: "The sub task is in the last place" }, { type: "warning" });
                                return false;
                            }
                            let temp = sub_tasks[i].sub_ordinal;
                            data_post["tasks_ord"].push(
                                { "task_id": sub_tasks[i].id, "ordinal": null, "sub_ordinal": sub_tasks[i + 1].sub_ordinal },
                                { "task_id": sub_tasks[i + 1].id, "ordinal": null, "sub_ordinal": temp }
                            );
                            target_task_id = sub_tasks[i + 1].id;
                        }
                        if (sub_tasks[i].id == task_id) { break }
                    }
                }

                if (!flag) {
                    self.getApp().notify({ message: "The task doesn't exist" }, { type: "warning" });
                    return false;
                }
                if (data_post["tasks_ord"].length <= 0) {
                    self.getApp().notify({ message: "The target task doesn't exist" }, { type: "warning" });
                    return false;
                }
                // add others task  
                if (!parent_task_id) {
                    for (let i = 0; i < parent_tasks.length; i++) {
                        if (!parent_tasks[i]?.id) { continue };
                        if (parent_tasks[i].id == task_id) { continue };
                        if (parent_tasks[i].id == target_task_id) { continue };
                        data_post["tasks_ord"].push({
                            "task_id": parent_tasks[i].id,
                            "ordinal": parent_tasks[i].ordinal, "sub_ordinal": parent_tasks[i].sub_ordinal
                        });
                    }
                } else if (!!parent_task_id) {
                    for (let i = 0; i < sub_tasks.length; i++) {
                        if (!sub_tasks[i]?.id) { continue };
                        if (sub_tasks[i].id == task_id) { continue };
                        if (sub_tasks[i].id == target_task_id) { continue };
                        data_post["tasks_ord"].push({
                            "task_id": sub_tasks[i].id,
                            "ordinal": sub_tasks[i].ordinal, "sub_ordinal": sub_tasks[i].sub_ordinal
                        });
                    }
                }

                self.change_card_position(data_post);
            });
            self.$el.find('#create_sprint').unbind("click").bind("click", function () {
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                let addSprintDialogView = new SprintDialogView({
                    viewData: {
                        "project_id": project_id,
                        "project": store_data.project
                    }
                });
                addSprintDialogView.on("project_sprint", function (event) {
                    self.fetch_data();
                });
                addSprintDialogView.dialog({ "size": "small" });
            });
            self.$el.find(`[data-key="sprint-edit"]`).unbind("click").bind("click", function () {
                let sprint_id = this.dataset.id;
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                let editSprintDialogView = new SprintDialogView({
                    viewData: {
                        "id": sprint_id,
                        "dialog_type": "edit_sprint",
                        "project_id": project_id,
                        "project": store_data.project
                    }
                });

                editSprintDialogView.on("project_sprint", function (event) {
                    self.fetch_data();
                });
                editSprintDialogView.dialog({ "size": "small" });
            });

            self.$el.find(`[data-key="sprint-start"]`).unbind("click").bind("click", function () {
                let sprint_id = this.closest(`[data-key="sprint-card"]`).dataset.id;
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                let startSprintDialogView = new SprintDialogView({
                    viewData: {
                        "id": sprint_id,
                        "dialog_type": "start_sprint",
                        "project_id": project_id,
                        "project": store_data.project
                    }
                });
                startSprintDialogView.on("project_sprint", function (event) {
                    self.fetch_data();
                });
                startSprintDialogView.dialog({ "size": "small" });
            });

            self.$el.find(`[data-key="sprint-complete"]`).unbind("click").bind("click", function () {
                let sprint_id = this.closest(`[data-key="sprint-card"]`).dataset.id;
                let sprint_data = self.$el.find(this).closest(`[data-key="sprint-card"]`).data("card_data");
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                let completeSprintDialogView = new CompleteSprintDialogView({
                    viewData: {
                        "id": sprint_id,
                        "project_id": project_id,
                        "project": store_data.project,
                        "sprint_data": sprint_data
                    }
                });

                completeSprintDialogView.on("project_sprint", function (event) {
                    self.fetch_data();
                });
                completeSprintDialogView.dialog({ "size": "small" });
            });

            self.$el.find(`[data-key="sprint-delete"]`).unbind("click").bind("click", function () {
                let sprint_id = this.closest(`[data-key="sprint-card"]`).dataset.id;
                let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                    <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                    <div style="text-align: center; font-size: 1.5rem;">
                      <div class="mt-2">Are you sure you want to delete?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        var path = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName2 +
                            '/' + sprint_id;
                        $.ajax({
                            url: path,
                            type: 'DELETE',
                            headers: { 'content-type': 'application/json' },
                            dataType: 'json',
                            success: function (response) {
                                self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                                self.fetch_data();
                            },
                            error: function (request, textStatus, errorThrown) {
                                try {
                                    self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                                } catch (err) {
                                    self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                                }
                            }
                        });
                    }
                });
                if (window.matchMedia('(max-width: 576px)').matches) {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
                } else {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
                }
            });

            self.$el.find(`[data-epic]`).unbind("click").bind("click", function () {
                let epic_arrow = this.dataset.epic;
                let epic_id = this.closest(`[data-key="epic-card"]`).dataset.id;
                self.$el.find(this).hide();
                if (epic_arrow === "down") {
                    self.$el.find(this).closest(`[data-key="epic-card"]`).find(
                        `[data-area="${epic_id}"]`).hide();
                    self.$el.find(this).closest(`div`).find(`[data-epic="right"]`).show();
                } else if (epic_arrow === "right") {
                    self.$el.find(this).closest(`[data-key="epic-card"]`).find(
                        `[data-area="${epic_id}"]`).show();
                    self.$el.find(this).closest(`div`).find(`[data-epic="down"]`).show();
                }

            });

            self.$el.find(`[data-key="edit-epic"]`).unbind("click").bind("click", function (event) {
                event.stopPropagation();
                let epic_id = this.closest(`[data-key="epic-card"]`).dataset.id;
                let project_id = self.getApp().getRouter().getParam("project_id");
                if (!project_id) {
                    self.getApp().notify({ message: "Project id not found!" }, { type: "successful" });
                    return false;
                }
                let editEpicDialogView = new EpicDialogView({
                    viewData: {
                        "id": epic_id,
                        "project_id": project_id,
                        "project": store_data.project
                    }
                });
                editEpicDialogView.on("project_epic", function (event) {
                    if (!!self.getApp().getRouter().getParam("epic_id")) {
                        self.getApp().getRouter().refresh();
                    } else {
                        self.fetch_data();
                    }
                });
                editEpicDialogView.dialog({ "size": "small" });
            });

            self.$el.find(`[data-key="epic-card"]`).unbind("click").bind("click", function () {
                let epic_id = this.dataset.id;
                if (!epic_id) { return false; }
                if (epic_id == self.getApp().getRouter().getParam("epic_id")) {
                    let path = self.back_bone_route + "?project_id=" + self.project_id;
                    self.getApp().getRouter().navigate(path);
                } else {
                    let path = self.back_bone_route + "?project_id=" + self.project_id + "&epic_id=" + epic_id;
                    self.getApp().getRouter().navigate(path);
                }
            });

            self.$el.find(`[data-key="clear-epic-filter"]`).unbind("click").bind("click", function () {
                let path = self.back_bone_route + "?project_id=" + self.project_id;
                self.getApp().getRouter().navigate(path);
            });

            // self.$el.find("#search_task").val("");
            let $textEl = self.$el.find("#search_task");
            let time_outs = [], stored_val = null;
            $textEl.unbind("keyup").bind("keyup", function (event) {
                if (stored_val !== $textEl.val()) {
                    time_outs.push(setTimeout(function () {
                        self.fetch_data();
                    }, 600));
                    stored_val = $textEl.val();
                }
            });
            $textEl.unbind("keypress").bind("keypress", function (event) {
                let time_outs_lenght = time_outs.length;
                if (time_outs_lenght > 0) {
                    for (let i = 0; i < time_outs_lenght; i++) {
                        clearTimeout(time_outs[i]);
                    }
                }
            });

            self.$el.find(`#btn_refresh`).unbind("click").bind("click", function () {
                self.fetch_data();
            });

            self.$el.find('#btn_clear_filter').click(function () {
                self.filterObj = {};
                self.fetch_data();
            });
        },
        render_epic: function () {
            var self = this;
            let epics_html = '';
            let epics_in_project = store_data?.epic;
            if (!!epics_in_project && epics_in_project.length > 0) {
                for (let i = 0; i < epics_in_project.length; i++) {
                    epics_html += self.gen_epic_html(epics_in_project[i]);
                }
            }

            let epic_cont_html = `<div class="col-md-2" id="${self.epic_container}">
                <div class="sprint-card">
                    <div class="bootstrap-css">
                        <div class="d-flex align-items-center justify-content-center flex-wrap mb-3">
                            <div class="ms-3 text-bold">Epic</div>
                            <div data-key="clear-epic-filter"
                                class="ms-3 bg-info rounded-pill badge text-bold hover-pointer hover-grow1">
                                <i class="fas fa-recycle"></i></div>
                            <button type="button" class="bootbox-close-button close ms-auto" data-id="close_all_epic"
                                aria-hidden="true" style="width: 25px; height: 25px;">×</button>
                        </div>
                    </div>
                    <div data-key="epic_container">${epics_html}</div>
                    <div class="bootstrap-css">
                        <div class="d-flex">
                            <div class="btn-sm btn btn-create-back-log" id="create_epic"><i class="fas fa-plus mr-2"></i>Create Epic
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;

            self.$el.find("#" + self.epic_container).remove();
            self.$el.find(self.backlog_container).prepend(epic_cont_html);
            self.$el.find(`[data-id="close_all_epic"]`).unbind("click").bind("click", function () {
                self.$el.find("#" + self.epic_container).hide();
            });
            if (jQuery(window).width() >= 768 && jQuery(window).width() < 992) {
                self.$el.find("#" + self.epic_container).hide();
            }
        },
        gen_epic_html: function (epic_data = null) {
            if (!epic_data) {
                return '';
            }
            let epic_id = this.getApp().getRouter().getParam("epic_id");
            let epic_active = '';
            if (!!epic_data?.id && epic_id == epic_data.id) { epic_active = "active" }
            let start_date = epic_data?.start_time ? moment.unix(parseInt(epic_data.start_time)).format("DD/MM/YYYY hh:mm") : " - ";
            let due_date = epic_data?.due_time ? moment.unix(parseInt(epic_data.due_time)).format("DD/MM/YYYY hh:mm") : " - ";
            let epic_html = `<div class="epic-card hover-pointer ${epic_active ?? ''}" 
                    data-key="epic-card" data-id="${epic_data?.id ?? ''}">
                <div><i class="fa-xs fas fa-chevron-down mr-3 hover-pointer" data-epic="down"></i>
                <i class="fa-xs fas fa-chevron-right mr-3 hover-pointer" 
                    data-epic="right" style="display: none;"></i>
                <span data-key="epic_name">${epic_data?.name ?? ''}</span></div>
                <div data-area="${epic_data?.id ?? ''}">
                    <div class="epic_space"></div>
                    <div>Start date</div>
                    <div><small>${start_date}</small></div>
                    <div>Due date</div>
                    <div><small>${due_date}</small></div>
                    <div class="btn-sm btn btn-create-back-log" data-key="edit-epic">View all details</div>
                </div>
            </div>`;
            return epic_html;
        },
        get_epic_data: function (epic_id) {
            if (!epic_id) {
                return false;
            }
            let epics_in_project = store_data?.epic;
            if (!!epics_in_project && epics_in_project.length > 0) {
                for (let i = 0; i < epics_in_project.length; i++) {
                    if (epic_id == epics_in_project[i]?.id) {
                        return epics_in_project[i];
                    }
                }
            }
        },
        render_backlog: function () {
            var self = this;
            self.$el.find(`[data-key="back_log"]`).html('');
            ///// tasks_in_back_log            
            group_tasks = {};
            group_tasks["back_log"] = [];
            //// group_tasks["sprint_id"] = [];
            let count_tasks = {};

            let task_status_total = { "open": 0, "processing": 0, "cancelled": 0, "completed": 0 };
            let task_status_backlog = { "open": 0, "processing": 0, "cancelled": 0, "completed": 0 };

            let tasks_in_project = store_data?.task;
            if (!!tasks_in_project && tasks_in_project.length > 0) {
                for (let i = 0; i < tasks_in_project.length; i++) {
                    let task_status_ = self.task_status(tasks_in_project[i].status);
                    if (!!task_status_ && task_status_total.hasOwnProperty(task_status_)) {
                        task_status_total[task_status_] += 1;
                    }
                    if (!tasks_in_project[i].sprint_id) {
                        let task_html = self.gen_task_html(tasks_in_project[i]);
                        self.$el.find(`[data-key="back_log"]`).append(task_html);
                        if (!!task_status_ && task_status_backlog.hasOwnProperty(task_status_)) {
                            task_status_backlog[task_status_] += 1;
                        }
                        group_tasks["back_log"].push(tasks_in_project[i]);
                        count_tasks["back_log"] = count_tasks["back_log"] ? (count_tasks["back_log"] + 1) : 1;
                    } else if (!!group_tasks[tasks_in_project[i].sprint_id]) {
                        group_tasks[tasks_in_project[i].sprint_id].push(tasks_in_project[i]);
                        count_tasks[tasks_in_project[i].sprint_id] += 1;
                    } else {
                        group_tasks[tasks_in_project[i].sprint_id] = [];
                        group_tasks[tasks_in_project[i].sprint_id].push(tasks_in_project[i]);
                        count_tasks[tasks_in_project[i].sprint_id] = 1;
                    }
                }
            }
            self.$el.find(`[data-key="sprint_container"]`).html('');
            let sprints_in_project = store_data?.sprint;
            if (!sprints_in_project || sprints_in_project.length <= 0) { sprints_in_project = [] }
            for (let i = 0; i < sprints_in_project.length; i++) {
                if (sprints_in_project[i]?.status == "completed") {
                    continue;
                }
                let tasks = [];
                if (!!group_tasks[sprints_in_project[i]?.id]) {
                    tasks = group_tasks[sprints_in_project[i].id];
                }
                let sprint_obj = {
                    ...sprints_in_project[i],
                    ...{ "count_tasks": count_tasks[sprints_in_project[i]?.id] }
                };
                self.append_sprint(sprint_obj, tasks);
            }
            self.$el.find(`[data-id="back_log_tasks"]`).html('(' + (count_tasks["back_log"] ?? 0) + ' issues)');

            let tasks_status_total_html = `<div class="ms-auto bg-default rounded-pill badge text-bold">${task_status_total["open"]}</div>
                <div class="ms-3 bg-info rounded-pill badge text-bold">${task_status_total["processing"]}</div>
                <div class="ms-3 bg-success rounded-pill badge text-bold">${task_status_total["completed"]}</div>
                <div class="ms-3 bg-danger rounded-pill badge text-bold">${task_status_total["cancelled"]}</div>`;
            self.$el.find(`#total_task_status`).html(tasks_status_total_html);
            let tasks_status_backlog_html = `<div class="ms-auto bg-default rounded-pill badge text-bold">${task_status_backlog["open"]}</div>
            <div class="ms-3 bg-info rounded-pill badge text-bold">${task_status_backlog["processing"]}</div>
            <div class="ms-3 bg-success rounded-pill badge text-bold">${task_status_backlog["completed"]}</div>
            <div class="ms-3 bg-danger rounded-pill badge text-bold">${task_status_backlog["cancelled"]}</div>`;
            self.$el.find(`#back_log_task_status`).html(tasks_status_backlog_html);
        },
        append_sprint: function (sprint_data = {}, tasks = []) {
            var self = this;
            let tasks_html = '';
            let count_status = { "open": 0, "processing": 0, "cancelled": 0, "completed": 0 };
            for (let i = 0; i < tasks.length; i++) {
                tasks_html += self.gen_task_html(tasks[i]);
                let task_status_ = self.task_status(tasks[i].status);
                if (!!task_status_ && count_status.hasOwnProperty(task_status_)) {
                    count_status[task_status_] += 1;
                }
            }
            let due_time = '';
            if (!!sprint_data?.start_time) {
                due_time += moment.unix(parseInt(sprint_data.start_time)).format("DD/MM/YYYY");
            }
            if (!!sprint_data?.end_time) {
                due_time += " - " + moment.unix(parseInt(sprint_data.end_time)).format("DD/MM/YYYY");
            }
            let btn_sprint = '';
            if (sprint_data.status == "open") {
                btn_sprint = `<div class="ms-sm-3 ms-auto btn btn-sm btn-sprint" data-key="sprint-start">Start Sprint</div>`;
            } else {
                btn_sprint = `<div class="ms-sm-3 ms-auto btn btn-sm btn-sprint" data-key="sprint-complete">Complete Sprint</div>`;
            }
            let html_ = `<div class="sprint-card" data-key="sprint-card" data-id="${sprint_data?.id ?? ''}">
				<div class="bootstrap-css">
					<div class="d-flex align-items-center justify-content-center flex-wrap mb-3">
						<div class="ms-3 me-auto text-bold hover-pointer hover-grow1" data-key="sprint-edit" data-id="${sprint_data?.id ?? ''}">
                            Sprint: ${sprint_data?.name ?? " - "} 
                            <span style="font-style: italic;">(${sprint_data?.count_tasks ?? 0} issues)</span>
                            <small> ${due_time} </small>
                        </div>
                        <div class="ms-auto">
                            <div class="ms-sm-3 ms-auto mt-1 bg-default rounded-pill badge text-bold">${count_status["open"]}</div>
                            <div class="ms-sm-3 ms-3 mt-1 bg-info rounded-pill badge text-bold">${count_status["processing"]}</div>
                            <div class="ms-sm-3 ms-3 mt-1 bg-success rounded-pill badge text-bold">${count_status["completed"]}</div>
                            <div class="ms-sm-3 mx-3 mt-1 bg-danger rounded-pill badge text-bold">${count_status["cancelled"]}</div>
                            ${btn_sprint}
                            <div class="ms-sm-3 ms-3 mt-1 btn btn-sm text-danger" data-key="sprint-delete"><i class="fas fi fa-trash"></i></div>					
                        </div>						
					</div>
				</div>
                <div class="bootstrap-css">
					<div class="div-table-back-log">
						${tasks_html ?? ''}						
					</div>
				</div>
				<div class="bootstrap-css">
					<div class="d-flex">
						<div class="btn-sm btn btn-create-task w-auto text-left" data-id="create_task">
                        <i class="fas fa-plus mr-2"></i>Create Task</div>
					</div>
				</div>
			</div>`;
            let card_data = {};
            card_data["count_status"] = count_status;
            card_data["model"] = sprint_data;
            let trow_ = $(html_).data("card_data", card_data);
            self.$el.find(`[data-key="sprint_container"]`).append(trow_);
        },
        gen_task_html: function (task_data = null) {
            var self = this;
            if (!task_data) {
                return '';
            }

            let assignee_avatar = task_data?.assignee_name ? task_data.assignee_name[0] : "-";
            let assignee_tooltip = task_data?.assignee_name ?
                `<div class="avatar-tooltip">${task_data.assignee_name}</div>` : "";;
            let processing_time = task_data?.processing_time ? moment.unix(parseInt(task_data.processing_time)).format("DD/MM/YYYY") : "";
            let end_time = task_data?.end_time ? " - " + moment.unix(parseInt(task_data.end_time)).format("DD/MM/YYYY") : "";
            let task_html = `<div class="row-back-log row hover-pointer" data-key="task" 
                data-id="${task_data?.id ?? ""}" data-parentid="${task_data?.parent_task_id ?? ""}">
                <div class="col-back-log col-xxl-auto col-lg-auto col-md-auto col-sm-auto col-auto 
                    order-lg-1 order-lg-1 order-md-1 order-sm-1 order-1 my-0" style="min-width: 90px;">
                    <div class="d-flex align-items-center justify-content-start flex-wrap">
                        <div style="min-width: 30px;">
                            <img src="${static_url}/images/task/type/${list_type[task_data.type - 1 ?? 0].elem}.jpg" 
                            style="height: 20px; width: 20px; border-radius: 15%;" alt=""></div>
                        <div style="min-width: 45px;">
                            ${task_data?.code ? task_data.code : ""}</div>
                    </div>
                </div>     
                <div class="col-back-log col-xxl col-lg col-md-12 col-sm-12 col-12 
                    order-lg-2 order-lg-2 order-md-5 order-sm-5 order-5 my-0 me-auto">
                    <span class="text-md mb-0 text-left">
                    ${task_data.is_sub_task === 1 ? "- " : ""}${task_data.name}</span>
                    </span><span class="text-md mb-0 text-left">
                    ${task_data?.epic_name ? "(Epic: " + task_data.epic_name + ")" : ""}</span>  
                </div>                    
                <div class="col-back-log col-xxl-auto col-lg-auto col-md-auto col-sm-auto col-auto 
                    order-lg-3 order-lg-3 order-md-3 order-sm-3 order-3 my-0 ms-auto">
                    <div class="d-flex align-items-center justify-content-end flex-wrap">
                        <div class="text-md mb-0">${processing_time}</div>
                        <div class="text-md mb-0">${end_time}</div>
                        <div class="ms-2">
                            <div class="rounded-avatar">${assignee_avatar}${assignee_tooltip}</div>
                        </div>
                    </div>
                </div>              
                <div class="col-back-log col-xxl-auto col-lg-auto col-md-auto col-sm-auto col-auto 
                    order-lg-3 order-lg-4 order-md-4 order-sm-4 order-4 my-0 ms-lg-auto ms-sm-0 ms-auto">
                    <div class="d-flex align-items-center justify-content-end flex-wrap">
                        <div style="width: 60px;">
                            <span class="text-md mb-0 ${row_class_priority[task_data.priority - 1 ?? 0]}">
                            ${list_priority[task_data.priority - 1 ?? 0].text}</span>
                        </div>
                        <div class="text-end" style="width: 30px;">
                            <span class="text-md mb-0">
                                <img src="${static_url}/images/task/priorities/${list_priority[task_data.priority - 1 ?? 0].elem}.jpg" 
                                    style="height: 20px; width: 20px; border-radius: 15%;" alt=""></span>
                        </div>
                        <div class="text-center" style="width: 80px;">
                            <span class="text-md ms-1 mb-0 ${row_class_status[task_data.status - 1 ?? 0]}">
                            ${list_status[task_data.status - 1 ?? 0].text}</span>
                        </div>
                        <div data-key="ordinal-task" class="text-end" style="min-width: 30px; max-width: 60px;">
                            <span data-act="up" class="text-success text-bold fas fa-arrow-up hover-grow10"></span>
                            <span data-act="down" class="text-danger text-bold fas fa-arrow-down  hover-grow10"></span>
                        </div>
                    </div>
                </div>  
            </div>`;

            return task_html;
        },
        task_status: function (task_status = null) {
            if (!task_status) {
                return null;
            }
            if (task_status === 1) {
                return "open";
            } else if (task_status === 2 || task_status === 3 || task_status === 3) {
                return "processing";
            } else if (task_status === 6) {
                return "completed";
            } else if (task_status === 5) {
                return "cancelled";
            }
        },
        open_task: function (view_data = null) {
            if (!view_data) {
                return false;
            }
            var self = this;
            let openTaskDialogView = new TaskDialogView({
                viewData: view_data
            });
            openTaskDialogView.on("saveTask", function (event) {
                self.fetch_data();
            });
            openTaskDialogView.on("add_sub_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.on("open_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.dialog({ "size": "large" });
            // self.open_task({
            //     "id": task_id,
            //     "project_id": project_id
            // });
        },
        change_card_position: function (data_post = null) {
            var self = this;
            if (!data_post) { return false; }
            let ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix + "back_log/task/change_position";
            $.ajax({
                url: ajax_url, type: "POST",
                data: JSON.stringify(data_post),
                dataType: "json",
                success: function (response) {
                    self.getApp().notify({ message: "Change task card position successful" }, { type: "successful" });
                    self.fetch_data();
                },
                error: function () {
                    self.getApp().notify({ message: "Change task card position error" }, { type: "danger" });;
                },
            });
        },
    });
});