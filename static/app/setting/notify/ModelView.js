define(function (require) {
    "use strict";
    var $ = require("jquery"),
        _ = require("underscore"),
        Gonrin = require("gonrin");
    var template = require("text!./tpl/model.html");
    var schema = require("json!schema/NotifySchema.json");
    // var TemplateHelper = require("app/common/TemplateHelper");
    var Helper = require("app/common/Helper");

    var content_editor = null;
    var notify_types = [
        { text: "Email", value: "email" },
        { text: "Notify", value: "notify" },
        { text: "Instant message", value: "instant_message" }
    ];
    var is_active_options = require('json!app/constant/is_active.json');
    // var KeysDialogView = require('app/setting/notify/KeysDialogView');
    var content_keys_view =null;
    var KeysView = require('app/setting/notify/KeysView');

    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        onInit: true,
        collectionName: "notify",        
        static_field: "#content_keys",
        uiControl: {
            fields: [
                {
                    field: "notify_type",
                    textField: "text",
                    uicontrol: "combobox",
                    valueField: "value",
                    dataSource: notify_types,
                },
                {
                    field: "active",
                    textField: "text",
                    uicontrol: "combobox",
                    valueField: "value",
                    dataSource: is_active_options,
                },
            ],
        },
        tools: [
            {
                name: "defaultgr",
                type: "group",
                groupClass: "toolbar-group",
                buttons: [
                    {
                        name: "back", type: "button",
                        buttonClass: "btn btn-default btn-sm waves-effect waves-light",
                        label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Back"),
                        command: function () {
                            var self = this;
                            self.getApp().getRouter().navigate(self.collectionName + "/collection");
                        },
                    },
                    {
                        name: "save", type: "button",
                        buttonClass: "btn btn-success btn-sm waves-effect waves-light",
                        label: '<i class="far fa-save mr-1"></i> ' + gonrinApp().translate("Save"),
                        command: function () {
                            var self = this;
                            self.saveModel();
                        },
                        visible: function () {
                            return true;
                        },
                    },
                ],
            },
        ],
        render: function () {
            var self = this;
            content_editor = null;
            content_keys_view =null;
            var id = this.getApp().getRouter().getParam("id");
            if (id) {
                this.model.set("id", id);
                // loader.show();
                this.model.fetch({
                    success: function (data) {
                        // loader.hide();
                        self.applyBindings();
                        self.registerEvents();
                    },
                    error: function () {
                        // loader.hide();
                        self.getApp().notify(
                            { message: "Fetch error" },
                            { type: "danger" }
                        );
                    },
                });
            } else {
                self.applyBindings();
                self.registerEvents();
            }
        },
        saveModel: function () {
            var self = this;
            let editor_val = content_editor.getData();
            self.model.set({
                "content": editor_val
            });
            self.model.save(null, {
                success: function (model, respose, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });
                    self.getApp().getRouter().navigate(self.collectionName + "/collection");
                },
                error: function (model, xhr, options) {
                    try {
                        self.getApp().notify({ message: xhr.responseJSON.message }, { type: "danger" });
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" })
                    }
                },
            });
        },
        registerEvents: function () {
            const self = this;
            let expired_at_el = self.$el.find("#expired_at");
            expired_at_el.datepicker({
                classes: "", language: "vi",
                startDate: new Date(), dateFormat: "dd/mm/yyyy",
                position: "top left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                // callback events
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("expired_at", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("expired_at")) {
                expired_at_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("expired_at")) * 1000))
            } else {
                expired_at_el.datepicker().data("datepicker").selectDate(new Date())
            }

            let plan_send_at_el = self.$el.find("#plan_send_at");
            plan_send_at_el.datepicker({
                classes: "", language: "vi",
                startDate: new Date(), dateFormat: "dd/mm/yyyy",
                position: "top left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                // callback events
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("plan_send_at", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("plan_send_at")) {
                plan_send_at_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("plan_send_at")) * 1000))
            } else {
                plan_send_at_el.datepicker().data("datepicker").selectDate(new Date())
            }
            let content_val = self.model.get("content");
            if (!content_val) {
                content_val = `<p>Notification Template Content</p>`;
            }
            self.$el.find("#content").html(content_val);
            DecoupledEditor
                .create(document.querySelector('#content'), {
                    fontSize: {
                        options: [
                            9, 11, 13, 15, 17, 19, 21
                        ]
                    }
                })
                .then(editor => {
                    const toolbarContainer = document.querySelector('#toolbar-container');

                    toolbarContainer.appendChild(editor.ui.view.toolbar.element);
                    content_editor = editor;
                })
                .catch(error => {
                    console.error(error);
                });

            self.$el.find('[data-class="btn_full_screen"]').click(function () {
                var elem = document.getElementById("full_screen_content");
                if (elem.requestFullscreen) {
                    elem.requestFullscreen();
                } else if (elem.webkitRequestFullscreen) { /* Safari */
                    elem.webkitRequestFullscreen();
                } else if (elem.msRequestFullscreen) { /* IE11 */
                    elem.msRequestFullscreen();
                }
            });
            self.$el.find(".content_keys").unbind("click").bind("click", function () {
                if (self.$el.find(".content_keys").find(".field-dropdown-arrow").hasClass("active")) {
                    self.$el.find(".content_keys").find(".field-dropdown-arrow").removeClass("active");
                } else {
                    self.$el.find(".content_keys").find(".field-dropdown-arrow").addClass("active");
                }
                self.$el.find(self.static_field).toggle();
            });
            
           content_keys_view = new KeysView({
                el: self.static_field,
                viewData: {}
            });
           content_keys_view.render();

            self.selectize_notify_no();
        },
        load_notify_no: function (search_query = '', callback) {
            var self = this;
            let extra_params = '';
            if (!!search_query) {
                extra_params = extra_params + "&search_query=" + self.getApp().convert_khongdau(search_query);
            }
            var ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix +
                "list_notify_no?nums_results=10" + extra_params;
            $.ajax({
                url: ajax_url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    callback(response.objects);
                },
                error: function () {
                    callback();
                },
            });
        },
        selectize_notify_no: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#notify_no").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "notify_no",
                labelField: "notify_no",
                searchField: ["notify_no"],
                preload: true,
                placeholder: 'Choose notify code...',
                selectOnTab: true,

                load: function (query, callback) {
                    let notify_no = self.model.get('notify_no'); // chua optimize
                    if (count == 0 && !!self.model.get('notify_no')) {
                        self.$el.find('#notify_no')[0].selectize.addOption({
                            notify_no: notify_no
                        })
                        self.$el.find('#notify_no')[0].selectize.setValue(notify_no);
                        count += 1;
                    }
                    self.load_notify_no(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.notify_no ? `<span class="text-md mb-0 text-left">${item.notify_no}</span>` : '');
                        return '<div class="item_selectize px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = (item.notify_no ? `<span class="text-md mb-0 text-left">${item.notify_no}</span>` : '');
                        return '<div class="option_item_selectize px-2">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.model.set({
                        "notify_no": value
                    });
                },
                onItemRemove: function (value) {
                    self.model.set({
                        "notify_no": null
                    });
                }
            });
        },

    });
});
