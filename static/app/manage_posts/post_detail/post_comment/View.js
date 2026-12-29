define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/model.html');
    var CommentView = require('app/admin/view/task_comment/CommentView');
    // repo\static\js\app\admin\task_comment\CommentView.js
    // var   schema = require('json!schema/BlogSchema.json');
    return Gonrin.View.extend({
        template: template,
        // modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "article",
        pathCollectionName: "article_view",
        commentCollectionName: "comment",
        tools: [

        ],
        uiControl: {
            fields: [
            ]
        },
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;
            let param_id = this.getApp().getRouter().getParam("id");
            gonrinApp().showloading();
            window.scrollTo(0, 0);
            if (!!param_id) {
                self.fetchData(param_id);
            }
            self.registerEvents();
            gonrinApp().hideloading();
            self.renderComment(param_id);
            return this;
        },
        fetchData: function (article_id = null) {
            var self = this;
            let url_article = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName + "/" + article_id;
            $.ajax({
                url: url_article,
                dataType: "json",
                success: function (data) {
                    self.renderData(data.article);
                    self.recentPosts(data.recent_posts);
                    self.renderCategory(data.categories);
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("Before navigate login");
                }
            });
            // self.fetchComment(article_id);
        },
        renderComment: function (article_id = null) {
            // var self = this;
            if (!article_id) {
                return false;
            }
            var commentView = new CommentView({
                el: $('#comments'),
                viewData: { "article_id": article_id }
            });
            commentView.render();
        },
        registerEvents: function () {
            var self = this;
            $(".nav-item").removeClass("active");
        },
        renderData: function (object = {}) {
            var self = this;
            self.$el.find("#article_view").html("");
            // <img src="${static_url}/vendor/blog/assets/images/blog-thumb-01.jpg" alt="">
            let image_url = $.type(object?.image_url) === "string" ?
                object.image_url.replace("static", static_url) :
                `${static_url}/vendor/blog/assets/images/blog-post-02.jpg`;
            let category = object?.category?.title ? object?.category?.title : "";
            let content = object?.content ? object?.content.replaceAll("/static/", static_url + "/") : "<p>Nội dung bài viết chưa cập nhật.</p>";
            let html_article_view = `
                <div class="blog-post">
                    <div class="blog-thumb">
                        <img src="${image_url}" alt="">
                    </div>
                    <div class="down-content">
                        <span>${category}</span>
                        <a href="post-details.html">
                            <h4>${object?.title}</h4>
                        </a>
                        <ul class="post-info">
                            <li><a href="#">${object?.author}</a></li>
                            <li><a href="#">May 12, 2020</a></li>
                            <li><a href="#">10 Comments</a></li>
                        </ul>
                    </div>
                    <div class="article_content" style="text-align: justify;">
                        ${content}
                    </div>
                    <div class="down-content">
                        <div class="post-options">
                            <div class="row">
                                <div class="col-6">
                                    <ul class="post-tags" id ="tag">
                                        <li><i class="fa fa-tags"></i></li>
                                    </ul>
                                </div>
                                <div class="col-6">
                                    <ul class="post-share">
                                        <li><i class="fa fa-share-alt"></i></li>
                                        <li><a href="#">Facebook</a>,</li>
                                        <li><a href="#"> Twitter</a></li>
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            self.$el.find("#article_view").append(html_article_view);
            let blog_title = object?.blog?.title ? object?.blog?.title : "Blog";
            self.$el.find("#blog_title").html(blog_title);
            self.$el.find("#category_title").text(category);
            $.each(object?.tags, function (idx, item){
                let tags = item?.name;
                let handle = item?.handle;
                var html_tag_list = `
                <li><a href="#${handle}">${tags} |</a></li>`;
                self.$el.find("#tag").append(html_tag_list);
            });
            // self.$el.find("#all_blog_posts").prepend(html_blog_post);
        },
        renderCategory: function (objects) {
            var self = this;
            self.$el.find("#categories").html("");
            $.each(objects, function (idx, item) {
                let url_post = item?.handle;
                let title = item?.title;
                let html_categories = `
                    <li>
                        <a href="#${url_post}">
                            ${title}
                        </a>
                    </li>
                `;
                self.$el.find("#categories").append(html_categories);
            });
        },
        recentPosts: function (recent_posts) {
            var self = this;
            // RECENT POSTS
            self.$el.find("#recent_posts").html("");
            $.each(recent_posts, function (idx, item) {
                let url_post = item?.handle;
                let title = item?.title;
                let html_recent_post = `
                    <li>
                        <a href="#${url_post}">
                            <span>${title}</span>
                        </a>
                    </li>
                `;
                self.$el.find("#recent_posts").append(html_recent_post);
            });
        },
    });

});