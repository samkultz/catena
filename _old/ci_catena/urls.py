from django.contrib import admin
from django.urls import path
from old.homepage import views

urlpatterns = [
    path('admin/', admin.site.urls),
    # path('', views.homepage, name='homepage'),
    path('', views.render_markdown, name='render_markdown'),
    # path('render_markdown/', views.render_markdown, name='render_markdown'),
]
