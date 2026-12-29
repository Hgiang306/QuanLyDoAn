define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/model.html'),
        schema = require('json!schema/GroupProjectSchema.json');
    // var ProvinceModelDialogView = require('app/view/province/ModelDialogView');


    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "group_project",
        tools: [],
        uiControl: {},
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;
            self.initedDanhmuc = {};
            var id = this.getApp().getRouter().getParam("id");
            if (id) {
                //progresbar quay quay
                this.model.set('id', id);
                this.model.fetch({
                    success: function (data) {
                        self.$el.find("#title_model").html("Chỉnh sửa Nhóm Dự Án");
                        self.registerEvents(id);
                        self.renderProjectsTable(id);
                        self.renderMembersTable();
                        self.applyBindings();
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                // self.$el.find('#delete')
                self.$el.find("#title_model").html("Tạo mới Nhóm Dự Án");
                self.$el.find('#delete').hide();
                self.$el.find('#active_row').hide();
                self.registerEvents();
                self.applyBindings();
            }
        },
        registerEvents: function (id) {
            var self = this;
            // console.log("self.model====================", self.model.toJSON());
            self.$el.find('#active').combobox({
                textField: "text",
                valueField: "value",
                dataSource: [
                    { text: "Hoạt động", value: true },
                    { text: "Khóa Hoạt động", value: false }
                ],
            });
            self.$el.find("#save").unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find("#sync_open").unbind("click").bind("click", function () {
                // let data = JSON.stringify({
                //     "function": "open"
                // });
                // var url =
                //     (self.getApp().serviceURL || "") + "/api/v1/group_project/sync_state/" + id
                // $.ajax({
                //     url: url,
                //     data: data,
                //     type: "POST",
                //     dataType: "json",
                //     success: function (response) {
                //         self.getApp().notify(response.message);
                //         self.getApp().getRouter().refresh()
                //     },
                //     error: function (model, xhr, options) {
                //         self.getApp().notify(xhr);
                //         // console.log(xhr);
                //     },
                // });
                self.model.set({
                    "sync_state":1
                })
                self.getApp().notify("Vui lòng lưu lại nếu đã xác nhận mở đồng bộ")
            });
            self.$el.find("#sync_close").unbind("click").bind("click", function () {
                // let data = JSON.stringify({
                //     "function": "close"
                // });
                // var url =
                //     (self.getApp().serviceURL || "") + "/api/v1/group_project/sync_state/" + id
                // $.ajax({
                //     url: url,
                //     data: data,
                //     type: "POST",
                //     dataType: "json",
                //     success: function (response) {
                //         self.getApp().notify(response.message);
                //         self.getApp().getRouter().refresh()
                //     },
                //     error: function (model, xhr, options) {
                //         self.getApp().notify(xhr);
                //         // console.log(xhr);
                //     },
                // });
                self.model.set({
                    "sync_state":0
                })
                self.getApp().notify("Vui lòng lưu lại nếu đã xác nhận khoá đồng bộ")
            });
            self.$el.find('#back').click(function () {
                Backbone.history.history.back();
            });
            self.$el.find("#delete").unbind("click").bind("click", function () {
                self.model.destroy({
                    success: function (model, response) {
                        self.getApp().notify('Xoá dữ liệu thành công');
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self.getApp().getRouter().navigate(self.collectionName + "/collection");
                    },
                    error: function (model, xhr, options) {
                        self.getApp().notify('Xoá dữ liệu không thành công!');
                    }
                });
            });
            self.selectizeMemmbers();
            self.selectize_contract();
            self.selectize_organization();
        },
        saveModel: function () {
            var self = this;
            this.getApp().showloading();
            var currentUser = self.getApp().currentUser;
            let temp_members = self.model.get("members") ?? [];
            let flag = true;
            for (let i = 0; i < temp_members.length; i++) {
                if (temp_members[i].id == currentUser?.id && temp_members[i].id != null) {
                    flag = false;
                    break
                }
            }
            if (flag) {
                temp_members.push({ "id": currentUser?.id });
            }
            self.model.set({
                "author_id": currentUser?.id,
                "members": temp_members,
                "sync_state": 0
            });
            if (!self.validateData()) {
                self.getApp().notify({ message: 'Information invalid!' }, { type: "danger" });
                return false;
            }
            self.model.save(null, {
                success: function (model, respose, options) {
                    // console.log("respose=====", model, respose, options);
                    self.getApp().hideloading();
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
                    // self.getApp().notify("Đồng bộ tạo với group gitlab");
                    self.getApp().getRouter().navigate(self.collectionName + "/collection");
                },
                error: function (model, xhr, options) {
                    self.getApp().hideloading();
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });

                }
            });

        },
        renderProjectsTable: function (group_id = null, selectedPage = 1, pageSize = 5) {
            // projects_table
            if (!group_id) { return false; }
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'group_id': { '$eq': group_id } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/project?results_per_page=" + pageSize + '&page=' + selectedPage +
                (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    // console.log("response_project================", response);
                    let currPage = response?.page ?? 1;
                    let projectArr = response?.objects ?? [];
                    let total_pages = response?.total_pages ?? 1;
                    self.$el.find("#projects_table").grid({
                        tools: [],
                        paginationMode: "server",
                        context: self,
                        refresh: true,
                        // primaryField: "id",
                        fields: [
                            { field: "stt", label: "#", width: 20 },
                            { field: "name", label: "Dự Án", width: 200 },
                            { field: "ownership", label: "ownership", width: 200, },
                        ],
                        dataSource: projectArr,
                        pagination: {
                            page: currPage,
                            pageSize: pageSize,
                            totalPages: total_pages
                        },
                        onChangePage: function (event) {
                            let group_id = self.getApp().getRouter().getParam("id");
                            self.renderProjectsTable(group_id, event.page)
                        }
                        // onRowClick:  function (e) {
                        //     console.log('onRowClick========',e)
                        // },
                    });
                },
                error: function () {
                    callback();
                },
            });

        },
        renderMembersTable: function () {
            var self = this;
            // members_table
            let list_member = self.model.get("members");
            self.$el.find("#members_table").grid({
                showSortingIndicator: true,
                tools: [],
                fields: [
                    { field: "user_name", label: "Tài khoản", width: 200, sortable: { order: "asc" } },
                    { field: "email", label: "Email", width: 200, },
                ],
                /*orderBy:[
                    {
                        field: "age",
                        direction: "asc",
                        compare: function(a, b) {
                           return a - b;
                       }
                    },
                ],*/
                dataSource: list_member,
                // primaryField: "id",

                //  rowClass: function(data){
                //      if(data.user_name == "taikhoan_test_01"){
                //          return "text-info";
                //      }
                //      if(data.name === "XYZ"){
                //          return "Blue";
                //      }
                //  },

                //  pagination: {
                //      page: 1,
                //      pageSize: 3
                //  },

            });

        },
        loadMemmbers: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'gitlab_token': { '$notnull': null } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/user_compact?results_per_page=12" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    // console.log("response_user_compact================", response);
                    callback(response.objects);
                    // self.controlSelectize();
                },
                error: function () {
                    callback();
                },
            });

        },
        selectizeMemmbers: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#members").selectize({
                maxItems: 15,
                plugins: ["remove_button"],
                valueField: "id",
                labelField: "user_name",
                searchField: ["user_name", "name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn thành viên',
                selectOnTab: true,

                load: function (query, callback) {
                    let members_arr = self.model.get('members'); // chua optimize
                    if (count == 0 && members_arr.length > 0) {
                        let members_id_arr = []
                        members_arr.forEach(element => {
                            members_id_arr.push(element?.id);
                            self.$el.find('#members')[0].selectize.addOption({
                                id: element?.id,
                                user_name: element?.user_name
                            })
                        });
                        // console.log("members_id_arr========", members_id_arr);
                        self.$el.find('#members')[0].selectize.setValue(members_id_arr);
                        count += 1;
                    }
                    self.loadMemmbers(query, callback);
                    self.initedDanhmuc["members"] = true;
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.user_name ? '<span class="user_name">' + escape(item.user_name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item.user_name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.email + '</div>' : '');
                        return '<div>' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    if (!!self.initedDanhmuc) {
                        let model_members = self.model.get("members");
                        model_members.push({ id: value });
                        self.model.set({
                            "members": model_members
                        });
                    }

                },
                onItemRemove: function (value) {
                    // console.log("onItemRemove========", value);
                    let model_members = self.model.get("members");
                    // console.log("model_members========", model_members);
                    for (var i = 0; i < model_members.length; i++) {
                        // console.log("test_for_members========", i);
                        if (model_members[i]?.id === value) {
                            model_members.splice(i, 1);
                            i--;
                        }
                    }
                    // console.log("model_members========", model_members);
                    self.model.set({
                        "members": model_members
                    });
                }
            });
        },
        load_organization: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'active': { '$eq': true } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/organization?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    callback(response.objects);
                    // self.controlSelectize();
                },
                error: function () {
                    callback();
                },
            });

        },
        selectize_organization: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#organization_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Đơn vị',
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('organization_id');
                    if (count == 0 && !!self.model.get('organization_id')) {
                        self.$el.find('#organization_id')[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get('organization').name
                        })
                        self.$el.find('#organization_id')[0].selectize.setValue(select_val);
                        count += 1;
                    }
                    self.load_organization(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
                        return '<div class=" px-2 border-bottom">' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.model.set({
                        "organization_id": value
                    });
                },
                onItemRemove: function () {
                    self.model.set({
                        "organization_id": null
                    });
                    // self.controlSelectize();
                }
            });
        },

        load_contract: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'active': { '$eq': true } }
            ];
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/contract?results_per_page=12" + "&q=" + JSON.stringify(query_filter);
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    callback(response.objects);
                    // if (!!self.model.get('contract_id') && self.autoFillDanhmuc) {
                    //     self.$el.find('#contract_id')[0].selectize.setValue(self.model.get('contract_id'));
                    //     self.autoFillDanhmuc = false;
                    // }
                    // self.controlSelectize();

                },
                error: function () {
                    callback();
                },
            });

        },
        selectize_contract: function () {
            var self = this;
            var count1 = 0;
            var $select = self.$el.find("#contract_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Hợp đồng',
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('contract_id');
                    if (count1 == 0 && !!self.model.get('contract_id')) {
                        self.$el.find('#contract_id')[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get('contract').name
                        })
                        self.$el.find('#contract_id')[0].selectize.setValue(select_val);
                        count1 += 1;
                    }
                    self.load_contract('', callback);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
                        return '<div class=" px-2 border-bottom">' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    // var obj = $select[0].selectize.options[value];
                    self.model.set({
                        "contract_id": value
                    });
                },
                onItemRemove: function () {
                    self.model.set({
                        "contract_id": null
                    });
                }
            });
        },


    });
});