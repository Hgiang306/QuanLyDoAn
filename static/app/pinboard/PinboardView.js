define(function (require) {
    "use strict";
    var $ = require("jquery"),
        _ = require("underscore"),
        Gonrin = require("gonrin");

    var template = require('text!./tpl/pinboard.html');
    var schema = require('json!schema/PostSchema.json');
    var TemplateHelper = require("app/common/TemplateHelper");
    var Helper = require("app/common/Helper");
    var store_data = [];
    // var PostView = require('app/pinboard/PostView');

    return Gonrin.View.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "post",
        pathCollectionName: "pinboard/posts",
        view_element: "#pinboard_container",
        react_path: "post_react",

        initialize: function () {
            this.getApp().showloading();
            // this.stored_data_model = {};
        },
        render: function () {
            // this.onInit();
            this.fetch_data();
        },
        fetch_data: function () {
            var self = this;
            let extra_params = '';
            let range_day = 7;

            let category_id = self.getApp().getRouter().getParam("category_id");
            if (!!category_id) {
                extra_params += ("&post_category_id=" + category_id);
            }
            // let title_for_search = self.$el.find("#search_post").val();
            // if (!!title_for_search) {
            //   extra_params += ("&title_for_search=" + title_for_search);
            // }
            let ajax_url = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName
                + "?range_day=" + range_day + extra_params;
            $.ajax({
                url: ajax_url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    store_data = response.objects;
                    self.render_posts();
                },
                error: function () {
                    console.log("fetch_data_error--------------");
                },
                complete: function () {
                    self.getApp().hideloading();
                }
            });
        },
        render_posts: function () {
            var self = this;
            let container = $(`<div class="row"></div>`);
            for (let i = 0; i < store_data.length; i++) {
                // const element = store_data[i];
                // let postView = new PostView({
                //     viewData: store_data[i]
                // });
                // postView.render();
                // mx-auto
                // $(``)                
                let card_html = self.render_content(store_data[i]);
                container.append(card_html);
            }

            self.$el.find(self.view_element).append(container);

            // for (let i = 0; i < store_data.length; i++) {
            //     if (!store_data[i].id) {
            //         continue;
            //     }
            //     self.get_picture(store_data[i].id);
            // }


            self.$el.find('[data-click="react"]').unbind("click").bind("click", function (event) {
                console.log("registerEvents", event);
                let element = this;
                // let post_id = self.$el.find(element).attr("data-id");
                let post_id = self.$el.find(element).closest(`[data-object="post_card"]`).attr("data-id");
                let author_user_id = self.getApp()?.currentUser?.id;
                let ele_react_status = parseInt(self.$el.find(element).attr("data-status"));
                // data - object="post_card" data - status="${react_status}"
                let post_card_react_status =
                    parseInt(self.$el.find(element).closest(`[data-object="post_card"]`).attr("data-status"));
                let new_react_status = 0;
                if (ele_react_status != post_card_react_status) {
                    new_react_status = ele_react_status;
                }

                self.process_react(post_id, author_user_id, new_react_status);
            });
        },
        render_content: function (post_data = null) {
            const self = this;
            if (!post_data) {
                return '';
            }
            console.log("post_data===============", post_data);

            let post_id = post_data?.id ? post_data.id : '';
            let post_title = post_data?.title ? post_data.title : '';
            let post_category_id = post_data?.category_id ? post_data.category_id : '';
            let post_category_name = post_data?.category_name ? '(' + post_data.category_name + ')' : '';
            let post_description = post_data?.description ? post_data.description : '';
            let post_profile_url = post_data?.author_profile_url ?
                post_data.author_profile_url.replace("/static", static_url) :
                static_url + 'images/icons/user_default.png';
            let post_author_name = post_data?.author_name ? post_data.author_name : '(No author)';
            let post_publish_at = post_data?.publish_at ?
                moment.unix(post_data.publish_at).format("MMM DD, YYYY HH:mm") : '';
            let post_picture_url = static_url + 'images/default_image.jpg';

            let like_active = '', dislike_active = '', react_status = 0;
            if (!!post_data?.self_post_react && post_data.self_post_react == 1) {
                like_active = "react_active"; react_status = 1;
            } else if (!!post_data?.self_post_react && post_data.self_post_react == -1) {
                dislike_active = "react_active"; react_status = -1;
            }

            let html_content = `<div class="d-flex justify-content-start mb-3">
                <div class="pt-3 me-3 float-start ">
                    <div class="avatar" style="width: 3rem; height: 3rem;">
                        <img src="${post_profile_url}" class="avatar-img">
                        <span class="avatar-status bg-success"></span>
                    </div>
                </div>
                <div class="row" style="flex-grow: 1; max-width: calc(100% - 4rem);">
                    <div class="col-12"><span class="text-medium-emphasis">${post_author_name}</span></div>
                    <div class="col-12 text-dark" style="overflow-wrap: break-word !important;">
                        <small class="text-medium-emphasis mt-1">${post_publish_at}</small>
                        <span class="text-medium-emphasis text-dark ms-3">
                            <a href="#pinboard/posts?category_id=${post_category_id}" target="_self"
                                rel="noopener noreferrer">${post_category_name}</a></span>
                    </div>
                </div>
            </div>
            <div class="text-bold">${post_title}</div>
            <div>${post_description}</div>
            <div class="text-center"><a href="#pinboard/post/detail?post_id=${post_id}" target="_self"
                    rel="noopener noreferrer">See more..</a></div>
            <div class="mt-3 mb-3 text-center" data-key="post_picture">
                <img src="${post_picture_url}" style="width: 100%;" alt="" srcset=""></div>`;
            // let content = $(html_content);
            // self.$el.find('#post_content').html(content);

            let post_card = `<div class="col-lg-6 col-md-6 col-sm-12 col-xs-12 col-12">
                <div class="white-box card" data-object="post_card" 
                data-id="${post_id}" data-status="${react_status}">
                    <div class="row">
                        <div class="col-md-12">
                            ${html_content}
                        <div class="col-md-12"> 
                        <div class="d-flex justify-content-around align-items-center"> 
                            <div class="text-bold hover-pointer ${like_active}" data-status="1" data-click="react">
                            <span class="text-bold me-3" data-id="count_like">${post_data?.count_like || ''}</span>
                            <span class="fas fa-thumbs-up fa-xl hover-pointer"></span></div>
                            <div class="text-bold hover-pointer ${dislike_active}"data-status="-1" data-click="react">
                            <span class="text-bold me-3" data-id="count_dislike">${post_data?.count_dislike || ''}</span>
                            <span class="fas fa-thumbs-down fa-xl hover-pointer"></span></div>
                            <a href="#pinboard/post/detail?post_id=${post_id}" target="_self"
                            rel="noopener noreferrer" class="text-bold text-dark hover-pointer">
                            <span class="text-bold me-3" data-id="count_comment">${post_data?.count_comment || ''}</span>
                            <span class="fas fa-comment fa-xl hover-pointer"></span></a>
                        </div>
                        </div>
                    </div>
                </div>
            </div>`;
            self.get_picture(post_id);
            return $(post_card);
        },
        process_react: function (post_id = null, author_user_id = null, react_status = 0) {
            console.log("CommentView Process process_react");
            let data = JSON.stringify({
                post_id: post_id,
                author_user_id: author_user_id,
                react_status: react_status
            });
            const self = this;
            $.ajax({
                url: self.getApp().serviceURL + self.urlPrefix + self.react_path,
                type: 'post',
                data: data,
                dataType: 'json',
                success: function (data) {
                    console.log("comment_likes_SUCCESS=============================", data);
                    if (!data) { return false }
                    let post_id = data.post_id;
                    if (!post_id) { return false }

                    self.$el.find(`[data-object="post_card"][data-id="${post_id}"]`).find(
                        '[data-click="react"]').removeClass("react_active");
                    if (data.react_status == 1 || data.react_status == '1') {
                        self.$el.find(`[data-object="post_card"][data-id="${post_id}"]`).find(
                            '[data-click="react"][data-status="1"]').addClass("react_active");
                    } else if (data.react_status == -1 || data.react_status == '-1') {
                        self.$el.find(`[data-object="post_card"][data-id="${post_id}"]`).find(
                            '[data-click="react"][data-status="-1"]').addClass("react_active");
                    }
                    let count_like = data?.count_like ? data.count_like : '';
                    let count_dislike = data?.count_dislike ? data.count_dislike : '';
                    self.$el.find(`[data-object="post_card"][data-id="${post_id}"]`).find(
                        '[data-id="count_like"]').html(count_like);
                    self.$el.find(`[data-object="post_card"][data-id="${post_id}"]`).find(
                        '[data-id="count_dislike"]').html(count_dislike);

                    self.$el.find(`[data-object="post_card"][data-id="${post_id}"]`).attr(
                        "data-status", data.react_status);

                },
                error: function (request, textStatus, errorThrown) {
                    //console.log(request);
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        },
        get_picture: function (post_id = null) {
            var self = this;
            if (!post_id) {
                return false;
            }
            console.log("get_picture_preview--------------", post_id);
            let ajax_url = self.getApp().serviceURL + self.urlPrefix + "picture/post/" + post_id;
            $.ajax({
                url: ajax_url,
                type: "GET",
                dataType: "json",
                beforeSend: function () {
                    self.getApp().showloading();
                },
                success: function (response) {
                    console.log("response--------------", response);
                    // self.render_picture(response, post_id);
                    self.render_picture(response["picture_base64"][0], post_id);
                },
                error: function () {
                    console.log("error--------------");
                },
                complete: function () {
                    self.getApp().hideloading();
                }
            });
        },
        render_picture: function (picture_base64 = null, post_id = null) {
            const self = this;
            console.log("picture_base64=================================", picture_base64);
            if (!post_id) {
                return false
            }
            if (!picture_base64) {
                return false
            }
            // if (!picture_base64["picture_base64"]) {
            //     return false
            // }
            let image_html = `<img src="data:image/png;base64,${picture_base64}"/>`
            // self.$el.find('#post_picture').html(image_html);
            self.$el.find(`[data-object="post_card"][data-id="${post_id}"] [data-key="post_picture"]`
            ).html(image_html);

        },
    });
});
